//! Safe in-place self-update for the launcher binary. A temporary helper lives outside the install
//! root, waits for the running launcher to exit, swaps the binary, verifies the new launcher starts
//! and restores the previous binary when it exits with an error.
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use crate::install::launcher_file_name;

fn backup_path(launcher: &Path) -> PathBuf {
    launcher.with_extension("old.exe").with_extension("old")
}

/// Extracts the `launcher` component binary into a temporary folder outside the install root so a
/// running executable can later be replaced (Windows locks running binaries).
pub fn extract_launcher_to_temp(
    archive: &Path,
    platform: &str,
) -> Result<PathBuf, String> {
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

/// Schedules a swap of `launcher` with `new_binary` after `current_pid` exits. Returns the path of
/// the temporary helper script/process directory.
pub fn schedule_launcher_swap(
    root: &Path,
    new_binary: &Path,
    current_pid: u32,
) -> Result<PathBuf, String> {
    let launcher = root.join(launcher_file_name(if cfg!(windows) {
        "win32-x64"
    } else {
        "linux-x64"
    }));
    let backup = backup_path(&launcher);
    let temp = std::env::temp_dir().join(format!("penny-self-update-{}", std::process::id()));
    let _ = fs::remove_dir_all(&temp);
    fs::create_dir_all(&temp).map_err(|error| error.to_string())?;
    let staged = temp.join(launcher.file_name().unwrap_or_default());
    fs::copy(new_binary, &staged).map_err(|error| error.to_string())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&staged, fs::Permissions::from_mode(0o755));
    }
    let _parent_arg = root.display().to_string();

    #[cfg(windows)]
    {
        let script = temp.join("swap.ps1");
        let text = format!(
            "$ErrorActionPreference='Stop'; \
             $pidToWait={pid}; \
             try {{ Wait-Process -Id $pidToWait -Timeout 60 -ErrorAction SilentlyContinue }} catch {{}}; \
             Start-Sleep -Milliseconds 700; \
             $launcher='{launcher}'; $staged='{staged}'; $backup='{backup}'; \
             if (Test-Path -LiteralPath $backup) {{ Remove-Item -LiteralPath $backup -Force -ErrorAction SilentlyContinue }}; \
             if (Test-Path -LiteralPath $launcher) {{ Move-Item -LiteralPath $launcher -Destination $backup -Force }}; \
             Move-Item -LiteralPath $staged -Destination $launcher -Force; \
             $p = Start-Process -FilePath $launcher -PassThru -ErrorAction Stop; \
             Start-Sleep -Seconds 4; \
             if ($p.HasExited -and $p.ExitCode -ne 0) {{ \
               Remove-Item -LiteralPath $launcher -Force -ErrorAction SilentlyContinue; \
               if (Test-Path -LiteralPath $backup) {{ Move-Item -LiteralPath $backup -Destination $launcher -Force }}; \
               Start-Process -FilePath $launcher -ErrorAction SilentlyContinue; \
             }} else {{ \
               Start-Sleep -Seconds 3; if (Test-Path -LiteralPath $backup) {{ Remove-Item -LiteralPath $backup -Force -ErrorAction SilentlyContinue }} \
             }}; \
             Remove-Item -LiteralPath '{parent}' -Recurse -Force -ErrorAction SilentlyContinue",
            pid = current_pid,
            launcher = launcher.display().to_string().replace('\'', "''"),
            staged = staged.display().to_string().replace('\'', "''"),
            backup = backup.display().to_string().replace('\'', "''"),
            parent = temp.display().to_string().replace('\'', "''"),
        );
        fs::write(&script, text).map_err(|error| error.to_string())?;
        Command::new("powershell")
            .arg("-NoProfile")
            .arg("-WindowStyle")
            .arg("Hidden")
            .arg("-ExecutionPolicy")
            .arg("Bypass")
            .arg("-File")
            .arg(&script)
            .spawn()
            .map_err(|error| error.to_string())?;
        return Ok(temp);
    }

    #[cfg(not(windows))]
    {
        let _ = _parent_arg;
        let script = temp.join("swap.sh");
        let text = format!(
            "#!/bin/sh\n\
             while kill -0 {pid} 2>/dev/null; do sleep 1; done\n\
             sleep 1\n\
             LAUNCHER='{launcher}'\n\
             STAGED='{staged}'\n\
             BACKUP='{backup}'\n\
             rm -f \"$BACKUP\"\n\
             if [ -f \"$LAUNCHER\" ]; then mv \"$LAUNCHER\" \"$BACKUP\"; fi\n\
             mv \"$STAGED\" \"$LAUNCHER\"\n\
             chmod +x \"$LAUNCHER\"\n\
             \"$LAUNCHER\" &\n\
             NEWPID=$!\n\
             sleep 5\n\
             if ! kill -0 \"$NEWPID\" 2>/dev/null; then\n\
               wait \"$NEWPID\"; CODE=$?\n\
               if [ \"$CODE\" -ne 0 ] && [ -f \"$BACKUP\" ]; then\n\
                 rm -f \"$LAUNCHER\"; mv \"$BACKUP\" \"$LAUNCHER\"; \"$LAUNCHER\" >/dev/null 2>&1 &\n\
               fi\n\
             else\n\
               sleep 5; rm -f \"$BACKUP\"\n\
             fi\n\
             rm -rf '{parent}'\n",
            pid = current_pid,
            launcher = launcher.display().to_string().replace('\'', "'\\''"),
            staged = staged.display().to_string().replace('\'', "'\\''"),
            backup = backup.display().to_string().replace('\'', "'\\''"),
            parent = temp.display().to_string().replace('\'', "'\\''"),
        );
        fs::write(&script, text).map_err(|error| error.to_string())?;
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = fs::set_permissions(&script, fs::Permissions::from_mode(0o755));
        }
        Command::new("sh")
            .arg("-c")
            .arg(format!("nohup '{}' >/dev/null 2>&1 &", script.display()))
            .spawn()
            .map_err(|error| error.to_string())?;
        Ok(temp)
    }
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
}
