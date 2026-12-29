//! Uninstall flow shared by the installer and launcher. It stops Penny's processes first, removes
//! shortcuts, registry entries and install files, and keeps user data by default. Deleting data
//! requires an explicit flag and a validated data path.
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{Duration, Instant};

fn shell_escape(value: &str) -> String {
    value.replace('\'', "''")
}

fn processes_matching(root: &Path, data: &Path) -> Vec<u32> {
    let self_pid = std::process::id();
    let root_text = root.display().to_string();
    let data_text = data.display().to_string();
    #[cfg(windows)]
    {
        let script = format!(
            "$self={self_pid}; \
             Get-CimInstance Win32_Process | Where-Object {{ \
               $_.ProcessId -ne $self -and ( \
                 ($_.ExecutablePath -and ($_.ExecutablePath -like '*{root}*' -or $_.ExecutablePath -like '*{data}*')) -or \
                 ($_.CommandLine -and ($_.CommandLine -like '*{root}*' -or $_.CommandLine -like '*{data}*')) \
               ) }} | ForEach-Object {{ $_.ProcessId }}",
            root = shell_escape(&root_text).replace('*', ""),
            data = shell_escape(&data_text).replace('*', ""),
        );
        let output = Command::new("powershell")
            .arg("-NoProfile")
            .arg("-Command")
            .arg(&script)
            .output();
        return output
            .ok()
            .map(|out| {
                String::from_utf8_lossy(&out.stdout)
                    .lines()
                    .filter_map(|line| line.trim().parse::<u32>().ok())
                    .collect()
            })
            .unwrap_or_default();
    }
    #[cfg(not(windows))]
    {
        let mut pids = Vec::new();
        for needle in [&root_text, &data_text] {
            if let Ok(output) = Command::new("pgrep").arg("-f").arg(needle).output() {
                for line in String::from_utf8_lossy(&output.stdout).lines() {
                    if let Ok(pid) = line.trim().parse::<u32>() {
                        if pid != self_pid && !pids.contains(&pid) {
                            pids.push(pid);
                        }
                    }
                }
            }
        }
        pids
    }
}

fn kill_pids(pids: &[u32]) {
    if pids.is_empty() {
        return;
    }
    #[cfg(windows)]
    {
        let list = pids.iter().map(|pid| pid.to_string()).collect::<Vec<_>>().join(",");
        let _ = Command::new("powershell")
            .arg("-NoProfile")
            .arg("-Command")
            .arg(format!(
                "foreach ($p in {list}.Split(',')) {{ Stop-Process -Id ([int]$p) -Force -ErrorAction SilentlyContinue }}"
            ))
            .status();
    }
    #[cfg(not(windows))]
    {
        for pid in pids {
            let _ = Command::new("kill").arg("-TERM").arg(pid.to_string()).status();
        }
        std::thread::sleep(Duration::from_millis(500));
        for pid in pids {
            let _ = Command::new("kill").arg("-KILL").arg(pid.to_string()).status();
        }
    }
}

/// Stops Penny, its Electron shell and the embedded PostgreSQL processes that belong to this
/// install. Fails (without deleting anything) when processes remain alive.
pub fn stop_penny(root: &Path, data: &Path) -> Result<(), String> {
    let start = Instant::now();
    loop {
        let pids = processes_matching(root, data);
        if pids.is_empty() {
            return Ok(());
        }
        if start.elapsed() < Duration::from_secs(10) {
            if start.elapsed() < Duration::from_millis(200) {
                kill_pids(&pids);
            }
            std::thread::sleep(Duration::from_millis(400));
            continue;
        }
        return Err(format!(
            "Penny is still running (processes: {:?}). Close Penny and the database first; nothing was deleted.",
            pids
        ));
    }
}

fn confirm(prompt: &str, assume_yes: bool) -> bool {
    if assume_yes {
        return true;
    }
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::WindowsAndMessaging::MessageBoxW;
        let text: Vec<u16> = prompt.encode_utf16().chain(std::iter::once(0)).collect();
        let title: Vec<u16> = "Penny".encode_utf16().chain(std::iter::once(0)).collect();
        // MB_YESNO | MB_ICONQUESTION, IDYES = 6
        let result = unsafe {
            MessageBoxW(
                std::ptr::null_mut(),
                text.as_ptr(),
                title.as_ptr(),
                0x4 | 0x20,
            )
        };
        return result == 6;
    }
    #[cfg(not(windows))]
    {
        print!("{prompt} [y/N] ");
        use std::io::{BufRead, Write};
        let _ = std::io::stdout().flush();
        let mut line = String::new();
        if std::io::stdin().lock().read_line(&mut line).is_err() {
            return false;
        }
        matches!(line.trim().to_lowercase().as_str(), "y" | "yes")
    }
}

fn validate_data_path(data: &Path) -> Result<(), String> {
    let components: Vec<_> = data.components().collect();
    let last = components.last().and_then(|part| match part {
        std::path::Component::Normal(name) => Some(name.to_string_lossy().to_lowercase()),
        _ => None,
    });
    let parent = components
        .get(components.len().saturating_sub(2))
        .and_then(|part| match part {
            std::path::Component::Normal(name) => Some(name.to_string_lossy().to_lowercase()),
            _ => None,
        });
    if last.as_deref() != Some("data") || parent.as_deref() != Some("penny") {
        return Err(format!(
            "refusing to delete an unvalidated data path: {}",
            data.display()
        ));
    }
    if components.len() < 3 {
        return Err("refusing to delete a top-level folder".into());
    }
    Ok(())
}

fn remove_windows_entries(root: &Path, launcher: &Path) {
    let script = format!(
        "$start=[Environment]::GetFolderPath('StartMenu') + '\\Programs'; \
         Get-ChildItem -LiteralPath $start -Filter 'Penny.lnk' -ErrorAction SilentlyContinue | Remove-Item -Force; \
         $desk=[Environment]::GetFolderPath('Desktop'); \
         Get-ChildItem -LiteralPath $desk -Filter 'Penny.lnk' -ErrorAction SilentlyContinue | Remove-Item -Force; \
         Remove-Item -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Penny' -Recurse -Force -ErrorAction SilentlyContinue; \
         $uninstallShortcut = Join-Path $start 'Uninstall Penny.lnk'; Remove-Item -LiteralPath $uninstallShortcut -Force -ErrorAction SilentlyContinue; \
         $root = '{root}'; $launcher = '{launcher}'; \
         if (Test-Path -LiteralPath $launcher) {{ Remove-Item -LiteralPath $launcher -Force -ErrorAction SilentlyContinue }}",
        root = shell_escape(&root.display().to_string()),
        launcher = shell_escape(&launcher.display().to_string()),
    );
    let _ = Command::new("powershell")
        .arg("-NoProfile")
        .arg("-ExecutionPolicy")
        .arg("Bypass")
        .arg("-Command")
        .arg(script)
        .status();
}

fn remove_linux_entries() {
    if let Ok(home) = std::env::var("HOME") {
        let apps = PathBuf::from(&home).join(".local/share/applications");
        for name in ["penny.desktop", "penny-uninstall.desktop"] {
            let _ = fs::remove_file(apps.join(name));
        }
        let icons = PathBuf::from(&home).join(".local/share/icons/hicolor");
        if icons.exists() {
            for entry in walkdir::WalkDir::new(&icons).into_iter().flatten() {
                let name = entry.file_name().to_string_lossy();
                if name == "penny.png" || name == "penny.svg" {
                    let _ = fs::remove_file(entry.path());
                }
            }
        }
    }
}

fn windows_cleanup_after_exit(root: &Path, data: &Path, delete_data: bool) {
    let temp = std::env::temp_dir().join(format!("penny-uninstall-{}", std::process::id()));
    let _ = fs::create_dir_all(&temp);
    let script = temp.join("cleanup.ps1");
    let mut commands = format!(
        "try {{ Wait-Process -Id {pid} -Timeout 60 -ErrorAction SilentlyContinue }} catch {{}}; \
         Start-Sleep -Milliseconds 800; \
         $root = '{root}'; \
         if (Test-Path -LiteralPath $root) {{ Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue }}",
        pid = std::process::id(),
        root = shell_escape(&root.display().to_string()),
    );
    if delete_data {
        commands.push_str(&format!(
            "; $data = '{data}'; if (Test-Path -LiteralPath $data) {{ Remove-Item -LiteralPath $data -Recurse -Force -ErrorAction SilentlyContinue }}",
            data = shell_escape(&data.display().to_string()),
        ));
    }
    commands.push_str("; Remove-Item -LiteralPath $MyInvocation.MyCommand.Path -Force -ErrorAction SilentlyContinue");
    if fs::write(&script, commands).is_ok() {
        let _ = Command::new("powershell")
            .arg("-NoProfile")
            .arg("-WindowStyle")
            .arg("Hidden")
            .arg("-ExecutionPolicy")
            .arg("Bypass")
            .arg("-File")
            .arg(&script)
            .spawn();
    }
}

/// Removes the installed application. User data is kept unless `delete_data` is true and the path
/// is validated. Returns Ok(false) when the user cancels.
pub fn uninstall(
    root: &Path,
    data: &Path,
    platform: &str,
    delete_data: bool,
    assume_yes: bool,
) -> Result<bool, String> {
    if delete_data {
        validate_data_path(data)?;
    }
    if !assume_yes {
        let prompt = if delete_data {
            format!(
                "Uninstall Penny and DELETE all user data?\n\nRemoved: the app in {} and all user data in {}.\nThis cannot be undone.",
                root.display(),
                data.display()
            )
        } else {
            format!(
                "Uninstall Penny?\n\nRemoved: the app in {}, its shortcuts and its uninstall entry.\nKept: your user data in {}.",
                root.display(),
                data.display()
            )
        };
        if !confirm(&prompt, false) {
            return Ok(false);
        }
    }
    stop_penny(root, data)?;
    let launcher = root.join(crate::install::launcher_file_name(platform));
    if platform.starts_with("win32") {
        remove_windows_entries(root, &launcher);
        windows_cleanup_after_exit(root, data, delete_data);
    } else {
        remove_linux_entries();
        if root.exists() {
            fs::remove_dir_all(root).map_err(|error| error.to_string())?;
        }
        if delete_data && data.exists() {
            fs::remove_dir_all(data).map_err(|error| error.to_string())?;
        }
    }
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deletes_data_only_for_a_validated_penny_data_path() {
        assert!(validate_data_path(Path::new("/home/me/.local/share/Penny/data")).is_ok());
        assert!(
            validate_data_path(Path::new("C:\\Users\\Me\\AppData\\Roaming\\Penny\\data")).is_ok()
        );
        assert!(validate_data_path(Path::new("/")).is_err());
        assert!(validate_data_path(Path::new("C:\\")).is_err());
        assert!(validate_data_path(Path::new("/home/me")).is_err());
        assert!(validate_data_path(Path::new("/tmp/not-penny/data")).is_err());
        assert!(validate_data_path(Path::new("/tmp/penny/data-evil")).is_err());
    }
}
