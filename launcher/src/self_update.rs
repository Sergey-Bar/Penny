//! Safe in-place self-update for the launcher binary. A temporary native helper (a copy of the
//! current launcher invoked with `--self-update-helper`) lives outside the install root, waits for
//! the running launcher process tree root to exit, swaps the binary atomically, starts the new
//! launcher, polls whether it stays alive, and restores the previous binary with a surfaced error
//! when it fails. No shell scripts and no fixed sleeps.
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

use crate::install::launcher_file_name;

fn backup_path(launcher: &Path) -> PathBuf {
    let name = launcher
        .file_name()
        .map(|value| value.to_string_lossy().to_string())
        .unwrap_or_else(|| launcher_file_name(if cfg!(windows) { "win32-x64" } else { "linux-x64" }).to_string());
    launcher.with_file_name(format!("{name}.old"))
}

/// Extracts the `launcher` component binary into a temporary folder outside the install root so a
/// running executable can later be replaced (Windows locks running binaries).
pub fn extract_launcher_to_temp(archive: &Path, platform: &str) -> Result<PathBuf, String> {
    let temp = std::env::temp_dir().join(format!("penny-launcher-update-{}", std::process::id()));
    let _ = fs::remove_dir_all(&temp);
    fs::create_dir_all(&temp).map_err(|error| error.to_string())?;
    crate::archive::extract_archive(archive, &temp, platform)?;
    let binary = temp.join(launcher_file_name(platform));
    if !binary.exists() {
        return Err(format!(
            "launcher archive did not contain {}",
            launcher_file_name(platform)
        ));
    }
    let target = temp.join(format!("new-{}", launcher_file_name(platform)));
    fs::copy(&binary, &target).map_err(|error| error.to_string())?;
    let _ = fs::remove_file(&binary);
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&target, fs::Permissions::from_mode(0o755));
    }
    Ok(target)
}

fn process_alive(pid: u32) -> bool {
    #[cfg(windows)]
    {
        use windows_sys::Win32::Foundation::{CloseHandle, WAIT_TIMEOUT};
        use windows_sys::Win32::System::Threading::{OpenProcess, WaitForSingleObject};
        const SYNCHRONIZE: u32 = 0x0010_0000;
        unsafe {
            let handle = OpenProcess(SYNCHRONIZE, 0, pid);
            if handle.is_null() {
                return false;
            }
            let state = WaitForSingleObject(handle, 0);
            CloseHandle(handle);
            state == WAIT_TIMEOUT
        }
    }
    #[cfg(not(windows))]
    {
        Path::new(&format!("/proc/{pid}")).exists()
    }
}

fn sleep(millis: u64) {
    std::thread::sleep(Duration::from_millis(millis));
}

/// Runs inside the temporary helper process: waits for `parent_pid` to exit, atomically swaps
/// `root`'s launcher with `new_binary`, launches the new launcher, verifies it stays alive for a
/// short handshake window, and rolls back with errors surfaced in the result file.
pub fn run_swap_helper(root: &Path, new_binary: &Path, parent_pid: u32) -> Result<(), String> {
    let platform = if cfg!(windows) { "win32-x64" } else { "linux-x64" };
    let launcher = root.join(launcher_file_name(platform));
    let backup = backup_path(&launcher);
    let temp_dir = new_binary
        .parent()
        .map(Path::to_path_buf)
        .unwrap_or_else(std::env::temp_dir);
    let result_file = temp_dir.join("result.txt");
    let outcome = (|| -> Result<(), String> {
        if !new_binary.is_file() {
            return Err(format!("staged launcher is missing: {}", new_binary.display()));
        }
        let deadline = Instant::now() + Duration::from_secs(90);
        while process_alive(parent_pid) {
            if Instant::now() >= deadline {
                return Err("the running Penny launcher did not exit within 90 seconds".into());
            }
            sleep(120);
        }
        if fs::symlink_metadata(&launcher)
            .map(|meta| meta.file_type().is_symlink())
            .unwrap_or(false)
        {
            return Err(format!("refusing to replace symlinked launcher: {}", launcher.display()));
        }
        let _ = fs::remove_file(&backup);
        if launcher.exists() {
            fs::rename(&launcher, &backup).map_err(|error| {
                format!("could not move the current launcher aside: {error}")
            })?;
        }
        if let Err(error) = fs::rename(new_binary, &launcher) {
            let _ = fs::rename(&backup, &launcher);
            return Err(format!("could not install the new launcher: {error}"));
        }
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = fs::set_permissions(&launcher, fs::Permissions::from_mode(0o755));
        }
        let mut child = Command::new(&launcher)
            .current_dir(root)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|error| {
                let _ = fs::rename(&backup, &launcher);
                format!("could not start the new launcher: {error}")
            })?;
        // Handshake: a launcher that exits non-zero quickly did not come up. A launcher that is still
        // running after the window (or exits cleanly because the user closed it) is accepted.
        let window = Instant::now() + Duration::from_secs(6);
        loop {
            match child.try_wait() {
                Ok(Some(status)) if !status.success() => {
                    let _ = fs::remove_file(&launcher);
                    if backup.exists() {
                        let _ = fs::rename(&backup, &launcher);
                        let _ = Command::new(&launcher)
                            .current_dir(root)
                            .stdin(Stdio::null())
                            .stdout(Stdio::null())
                            .stderr(Stdio::null())
                            .spawn();
                    }
                    return Err(format!(
                        "the new launcher exited with {:?}; restored the previous launcher",
                        status.code()
                    ));
                }
                Ok(Some(_)) => break,
                Ok(None) if Instant::now() >= window => break,
                Ok(None) => sleep(150),
                Err(error) => {
                    let _ = fs::rename(&backup, &launcher);
                    return Err(format!("could not monitor the new launcher: {error}"));
                }
            }
        }
        let _ = fs::remove_file(&backup);
        Ok(())
    })();
    let message = match &outcome {
        Ok(()) => "ok".to_string(),
        Err(error) => format!("error: {error}"),
    };
    let _ = fs::write(&result_file, format!("{message}\n"));
    #[cfg(not(windows))]
    {
        let _ = fs::remove_dir_all(&temp_dir);
    }
    outcome
}

/// Schedules the native swap helper. A copy of the current launcher is placed in a temp directory
/// outside the install root and invoked with `--self-update-helper`; it waits for this process to
/// exit before replacing the binary. Returns the helper directory.
pub fn schedule_launcher_swap(
    root: &Path,
    new_binary: &Path,
    current_pid: u32,
) -> Result<PathBuf, String> {
    let current = std::env::current_exe().map_err(|error| error.to_string())?;
    let temp = std::env::temp_dir().join(format!("penny-self-update-{}", std::process::id()));
    let _ = fs::remove_dir_all(&temp);
    fs::create_dir_all(&temp).map_err(|error| error.to_string())?;
    let name = if cfg!(windows) {
        "penny-swap-helper.exe"
    } else {
        "penny-swap-helper"
    };
    let helper = temp.join(name);
    fs::copy(&current, &helper).map_err(|error| error.to_string())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&helper, fs::Permissions::from_mode(0o755));
    }
    let staged = temp.join("new-launcher");
    fs::copy(new_binary, &staged).map_err(|error| error.to_string())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&staged, fs::Permissions::from_mode(0o755));
    }
    Command::new(&helper)
        .arg("--self-update-helper")
        .arg(root)
        .arg(&staged)
        .arg(current_pid.to_string())
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|error| error.to_string())?;
    Ok(temp)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_the_launcher_component_into_a_temp_location() {
        let platform = crate::install::platform_key().unwrap();
        let dir = tempfile::tempdir().unwrap();
        let name = launcher_file_name(&platform);
        let payload = b"launcher-binary";
        let mut tar_bytes = Vec::new();
        {
            let mut builder = tar::Builder::new(&mut tar_bytes);
            let mut header = tar::Header::new_gnu();
            header.set_size(payload.len() as u64);
            header.set_mode(0o755);
            header.set_cksum();
            builder
                .append_data(&mut header, name, &payload[..])
                .unwrap();
            builder.finish().unwrap();
        }
        let archive = dir.path().join("Penny-4.1.0-launcher.tar.zst");
        let compressed = zstd::encode_all(&tar_bytes[..], 0).unwrap();
        fs::write(&archive, compressed).unwrap();
        let extracted = extract_launcher_to_temp(&archive, &platform).unwrap();
        assert!(extracted.exists());
        assert_eq!(fs::read(&extracted).unwrap(), payload);
        assert!(extracted
            .file_name()
            .unwrap()
            .to_string_lossy()
            .starts_with("new-"));
        let _ = fs::remove_dir_all(extracted.parent().unwrap());
    }

    #[test]
    fn backup_name_keeps_the_original_extension() {
        let platform = if cfg!(windows) { "win32-x64" } else { "linux-x64" };
        let root = Path::new("/tmp/penny");
        let launcher = root.join(launcher_file_name(platform));
        let backup = backup_path(&launcher);
        assert!(backup.to_string_lossy().ends_with(".old"));
        assert!(backup.to_string_lossy().contains(&launcher_file_name(platform)));
    }
}
