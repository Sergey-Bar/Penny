//! Uninstall flow shared by the installer and launcher. It stops Penny's processes and embedded
//! PostgreSQL first, removes shortcuts, registry entries and install files, and asks the person
//! whether to delete user data (or accepts the explicit --delete-data --yes flags). Deleting data
//! also requires a validated canonical path that does not overlap the install root.
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{Duration, Instant};

fn shell_escape(value: &str) -> String {
    value.replace('\'', "''")
}

fn canonical_or_self(path: &Path) -> PathBuf {
    fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf())
}

fn overlaps(left: &Path, right: &Path) -> bool {
    left == right || left.starts_with(right) || right.starts_with(left)
}

fn home_candidates() -> Vec<PathBuf> {
    let mut homes = Vec::new();
    for key in ["HOME", "USERPROFILE"] {
        if let Ok(value) = std::env::var(key) {
            if !value.trim().is_empty() {
                homes.push(PathBuf::from(value));
            }
        }
    }
    homes
}

/// Exact process ownership check: the executable or command line must live under the install root or
/// data root, never a substring of an unrelated command.
#[cfg(not(windows))]
fn process_owned_by(pid: u32, roots: &[PathBuf]) -> bool {
    let proc_dir = PathBuf::from(format!("/proc/{pid}"));
    if !proc_dir.is_dir() {
        return false;
    }
    let exe = fs::read_link(proc_dir.join("exe")).ok();
    if let Some(exe) = exe {
        if roots.iter().any(|root| exe.starts_with(root)) {
            return true;
        }
    }
    let cmdline = fs::read(proc_dir.join("cmdline")).unwrap_or_default();
    let text = String::from_utf8_lossy(&cmdline).replace('\0', " ");
    roots.iter().any(|root| {
        let needle = root.display().to_string();
        text.split_whitespace().any(|part| {
            Path::new(part.trim_matches('"')).starts_with(root) || part == needle.as_str()
        })
    })
}

fn processes_matching(root: &Path, data: &Path) -> Vec<u32> {
    let self_pid = std::process::id();
    let roots = [canonical_or_self(root), canonical_or_self(data)];
    #[cfg(windows)]
    {
        let mut checks = Vec::new();
        for path in &roots {
            let escaped = shell_escape(&path.display().to_string());
            let query = format!("$_.ExecutablePath -like '{escaped}*' -or $_.CommandLine -like '*\"{escaped}*'");
            checks.push(query);
        }
        let script = format!(
            "$self={self_pid}; Get-CimInstance Win32_Process | Where-Object {{ $_.ProcessId -ne $self -and ({checks}) }} | ForEach-Object {{ $_.ProcessId }}",
            checks = checks.join(" -or "),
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
        if let Ok(entries) = fs::read_dir("/proc") {
            for entry in entries.flatten() {
                let name = entry.file_name();
                let Some(pid) = name.to_string_lossy().parse::<u32>().ok() else {
                    continue;
                };
                if pid == self_pid || pids.contains(&pid) {
                    continue;
                }
                if process_owned_by(pid, &roots) {
                    pids.push(pid);
                }
            }
        }
        pids
    }
}

fn signal_process(pid: u32, force: bool) {
    #[cfg(windows)]
    {
        let args = if force {
            format!(
                "Stop-Process -Id {pid} -Force -ErrorAction SilentlyContinue"
            )
        } else {
            format!("Stop-Process -Id {pid} -ErrorAction SilentlyContinue")
        };
        let _ = Command::new("powershell")
            .arg("-NoProfile")
            .arg("-Command")
            .arg(args)
            .status();
    }
    #[cfg(not(windows))]
    {
        let signal = if force { "-KILL" } else { "-TERM" };
        let _ = Command::new("kill").arg(signal).arg(pid.to_string()).status();
    }
}

fn try_stop_postgres(root: &Path, data: &Path) {
    let versions = root.join("versions");
    let Ok(entries) = fs::read_dir(&versions) else {
        return;
    };
    for entry in entries.flatten() {
        let bin = entry.path().join("postgres").join("bin");
        let pg_ctl = if cfg!(windows) {
            bin.join("pg_ctl.exe")
        } else {
            bin.join("pg_ctl")
        };
        if !pg_ctl.is_file() {
            continue;
        }
        let _ = Command::new(&pg_ctl)
            .arg("stop")
            .arg("-D")
            .arg(data)
            .arg("-m")
            .arg("fast")
            .arg("-w")
            .arg("-t")
            .arg("8")
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status();
        break;
    }
}

/// Stops Penny, its Electron shell and the embedded PostgreSQL processes that belong to this
/// install. Fails (without deleting anything) when processes remain alive.
pub fn stop_penny(root: &Path, data: &Path) -> Result<(), String> {
    try_stop_postgres(root, data);
    let deadline = Instant::now() + Duration::from_secs(12);
    let graceful_deadline = deadline
        .checked_sub(Duration::from_secs(4))
        .unwrap_or(deadline);
    let force_deadline = deadline + Duration::from_secs(3);
    let mut signalled = false;
    let mut killed = false;
    loop {
        let pids = processes_matching(root, data);
        if pids.is_empty() {
            return Ok(());
        }
        let now = Instant::now();
        if now >= force_deadline {
            return Err(format!(
                "Penny is still running (processes: {:?}). Close Penny and the database first; nothing was deleted.",
                pids
            ));
        }
        let force = killed || (signalled && now >= graceful_deadline);
        for pid in &pids {
            signal_process(*pid, force);
        }
        if now >= deadline {
            killed = true;
        }
        signalled = true;
        std::thread::sleep(Duration::from_millis(250));
    }
}

/// Asks whether to delete user data while uninstalling: Some(true) delete, Some(false) keep,
/// None cancel. The Control Panel entry calls this so the person explicitly chooses, and the
/// app never silently leaves the profile behind.
fn choose_delete_data(root: &Path, data: &Path) -> Option<bool> {
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::WindowsAndMessaging::MessageBoxW;
        let prompt = format!(
            "Uninstall Penny?\n\nYES — remove Penny AND delete all your data in {}\nNO — remove Penny and keep your data in {}\nCancel — keep everything.\n\nApp folder: {}",
            data.display(),
            data.display(),
            root.display()
        );
        let text: Vec<u16> = prompt.encode_utf16().chain(std::iter::once(0)).collect();
        let title: Vec<u16> = "Penny".encode_utf16().chain(std::iter::once(0)).collect();
        // MB_YESNOCANCEL | MB_ICONWARNING: YES=6, NO=7, CANCEL=2.
        let result = unsafe {
            MessageBoxW(
                std::ptr::null_mut(),
                text.as_ptr(),
                title.as_ptr(),
                0x3 | 0x30,
            )
        };
        match result {
            6 => Some(true),
            7 => Some(false),
            _ => None,
        }
    }
    #[cfg(not(windows))]
    {
        println!("Uninstall Penny?\n  App folder: {}\n  User data:  {}", root.display(), data.display());
        print!("Remove the app and [D]elete all data, remove app and [K]eep data, or [C]ancel? [K]: ");
        use std::io::{BufRead, Write};
        let _ = std::io::stdout().flush();
        let mut line = String::new();
        if std::io::stdin().lock().read_line(&mut line).is_err() {
            return None;
        }
        match line.trim().to_lowercase().as_str() {
            "d" | "delete" | "y" | "yes" => Some(true),
            "k" | "keep" | "n" | "no" | "" => Some(false),
            _ => None,
        }
    }
}

/// Lexical plus canonical validation of the data root: must be `.../Penny/data`, not a symlink, not
/// a top-level folder, not overlapping the install root, and must resolve to the real data folder.
pub fn validate_data_path(data: &Path, root: Option<&Path>) -> Result<(), String> {
    if let Ok(meta) = fs::symlink_metadata(data) {
        if meta.file_type().is_symlink() {
            return Err(format!(
                "refusing to delete a symlinked data path: {}",
                data.display()
            ));
        }
    }
    let raw = data.to_string_lossy().replace('\\', "/");
    let components: Vec<String> = raw
        .split('/')
        .filter(|part| !part.is_empty())
        .map(|part| part.to_lowercase())
        .collect();
    let last = components.last().map(String::as_str);
    let parent = components
        .get(components.len().saturating_sub(2))
        .map(String::as_str);
    if last != Some("data") || parent != Some("penny") {
        return Err(format!(
            "refusing to delete an unvalidated data path: {}",
            data.display()
        ));
    }
    if components.len() < 3 {
        return Err("refusing to delete a top-level folder".into());
    }
    let canonical_data = canonical_or_self(data);
    let canonical_parent = canonical_data
        .parent()
        .map(Path::to_path_buf)
        .unwrap_or_default();
    if canonical_parent.file_name().map(|name| name.to_string_lossy().to_lowercase()).as_deref()
        != Some("penny")
        || canonical_data
            .file_name()
            .map(|name| name.to_string_lossy().to_lowercase())
            .as_deref()
            != Some("data")
    {
        return Err(format!(
            "refusing to delete a data path that resolves outside Penny: {}",
            canonical_data.display()
        ));
    }
    if let Some(root) = root {
        let canonical_root = canonical_or_self(root);
        if overlaps(&canonical_root, &canonical_data) {
            return Err(format!(
                "refusing to delete data because it overlaps the install folder ({} and {})",
                canonical_root.display(),
                canonical_data.display()
            ));
        }
    }
    Ok(())
}

fn validate_uninstall_root(
    root: &Path,
    platform: &str,
    explicit_root: bool,
) -> Result<Option<PathBuf>, String> {
    if !root.exists() {
        return Ok(None);
    }
    let meta = fs::symlink_metadata(root).map_err(|error| error.to_string())?;
    if meta.file_type().is_symlink() {
        return Err(format!(
            "refusing to remove a symlinked install folder: {}",
            root.display()
        ));
    }
    if !meta.is_dir() {
        return Err(format!("install path is not a folder: {}", root.display()));
    }
    let canonical = canonical_or_self(root);
    if canonical.components().count() <= 1 {
        return Err("refusing to remove a filesystem root".into());
    }
    for home in home_candidates() {
        if canonical == canonical_or_self(&home) {
            return Err("refusing to remove the home folder".into());
        }
    }
    let data = canonical_or_self(&crate::install::default_data_dir(platform));
    if overlaps(&canonical, &data) {
        return Err(format!(
            "refusing to uninstall because the install folder {} overlaps the data folder {}",
            canonical.display(),
            data.display()
        ));
    }
    let marker = root.join(".penny-install.json");
    let known = marker.is_file()
        || root.join("state.json").is_file()
        || root.join("install.json").is_file()
        || crate::install::legacy_install_present(root, platform);
    if !known {
        return Err(format!(
            "refusing to remove {}: it is not a verified Penny installation (no ownership marker)",
            root.display()
        ));
    }
    if let Some(recorded) = crate::install::recorded_install_root(root) {
        if canonical_or_self(&recorded) != canonical && explicit_root {
            return Err(format!(
                "recorded install root {} does not match requested path {}; nothing was deleted",
                recorded.display(),
                canonical.display()
            ));
        }
    }
    Ok(Some(canonical))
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

fn xdg_data_dir() -> PathBuf {
    std::env::var("XDG_DATA_HOME")
        .ok()
        .filter(|value| !value.trim().is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| {
            let home = std::env::var("HOME").unwrap_or_default();
            PathBuf::from(home).join(".local/share")
        })
}

fn remove_linux_entries() {
    let data_home = xdg_data_dir();
    let apps = data_home.join("applications");
    for name in ["penny.desktop", "penny-uninstall.desktop"] {
        let _ = fs::remove_file(apps.join(name));
    }
    let icons = data_home.join("icons/hicolor");
    if icons.exists() {
        for entry in walkdir::WalkDir::new(&icons).into_iter().flatten() {
            let name = entry.file_name().to_string_lossy();
            if name == "penny.png" || name == "penny.svg" {
                let _ = fs::remove_file(entry.path());
            }
        }
    }
}

fn remove_root_sync(root: &Path) -> Result<(), String> {
    if root.exists() {
        fs::remove_dir_all(root)
            .map_err(|error| format!("could not remove the install folder {}: {error}", root.display()))?;
    }
    if root.exists() {
        return Err(format!(
            "the install folder {} could not be fully removed",
            root.display()
        ));
    }
    Ok(())
}

fn remove_data_sync(data: &Path) -> Result<(), String> {
    // Remove the whole Penny app-data folder (database, logs, Electron caches, port/locale)
    // when the validated data folder is <app-data>/data; nothing else is accepted.
    let target = {
        let parent = data.parent().map(Path::to_path_buf);
        let app_dir = parent.filter(|path| {
            path.file_name()
                .map(|name| name.to_string_lossy().to_lowercase() == "penny")
                .unwrap_or(false)
        });
        if data.file_name().map(|name| name == "data").unwrap_or(false) {
            app_dir.unwrap_or_else(|| data.to_path_buf())
        } else {
            data.to_path_buf()
        }
    };
    if target.exists() {
        fs::remove_dir_all(&target)
            .map_err(|error| format!("could not remove the data folder {}: {error}", target.display()))?;
    }
    if target.exists() {
        return Err(format!(
            "the data folder {} could not be fully removed",
            target.display()
        ));
    }
    Ok(())
}

/// Native deferred cleanup helper: waits for the uninstaller process to exit, then removes the
/// verified install root (and optionally data) and writes the result next to itself.
pub fn finish_uninstall_helper(
    root: &Path,
    data: Option<&Path>,
    parent_pid: u32,
) -> Result<(), String> {
    let deadline = Instant::now() + Duration::from_secs(90);
    while process_alive(parent_pid) {
        if Instant::now() >= deadline {
            return Err("the uninstaller did not exit within 90 seconds".into());
        }
        std::thread::sleep(Duration::from_millis(120));
    }
    remove_root_sync(root)?;
    if let Some(data) = data {
        remove_data_sync(data)?;
    }
    #[cfg(windows)]
    {
        // The helper runs from a temp folder; remove that folder a moment after it exits.
        if let Ok(exe) = std::env::current_exe() {
            if let Some(dir) = exe.parent() {
                if dir
                    .file_name()
                    .map(|name| name.to_string_lossy().starts_with("penny-uninstall-"))
                    .unwrap_or(false)
                {
                    let script = format!(
                        "ping 127.0.0.1 -n 2 >nul & rmdir /s /q \"{}\""
                        , dir.display());
                    let _ = Command::new("cmd")
                        .arg("/C")
                        .arg(script)
                        .stdin(std::process::Stdio::null())
                        .stdout(std::process::Stdio::null())
                        .stderr(std::process::Stdio::null())
                        .spawn();
                }
            }
        }
    }
    Ok(())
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

fn spawn_windows_cleanup_helper(root: &Path, data: &Path, delete_data: bool) -> Result<(), String> {
    // Copy the running uninstaller/launcher binary outside the install root so it can delete the
    // root after the original process exits. No PowerShell cleanup script is generated.
    let current = std::env::current_exe().map_err(|error| error.to_string())?;
    let temp = std::env::temp_dir().join(format!("penny-uninstall-{}", std::process::id()));
    let _ = fs::remove_dir_all(&temp);
    fs::create_dir_all(&temp).map_err(|error| error.to_string())?;
    let helper = temp.join("penny-cleanup-helper.exe");
    fs::copy(&current, &helper).map_err(|error| error.to_string())?;
    let mut command = Command::new(&helper);
    command
        .arg("--finish-uninstall")
        .arg(root)
        .arg(std::process::id().to_string());
    if delete_data {
        command.arg("--delete-data-verified").arg(data);
    }
    command
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
        .map_err(|error| error.to_string())?;
    Ok(())
}

/// Removes the installed application. User data is kept unless `delete_data` is true and the path
/// is validated. Returns Ok(false) when the user cancels.
pub fn uninstall_with_options(
    root: &Path,
    data: &Path,
    platform: &str,
    delete_data: bool,
    assume_yes: bool,
    explicit_root: bool,
) -> Result<bool, String> {
    if delete_data && !assume_yes {
        return Err("--delete-data requires explicit --yes confirmation; nothing was deleted".into());
    }
    let canonical_root = validate_uninstall_root(root, platform, explicit_root)?;
    let remove_data = if assume_yes {
        delete_data
    } else {
        match choose_delete_data(root, data) {
            Some(choice) => choice,
            None => return Ok(false),
        }
    };
    if remove_data {
        validate_data_path(data, Some(root))?;
    }
    stop_penny(root, data)?;
    let launcher = root.join(crate::install::launcher_file_name(platform));
    let target_root = canonical_root.unwrap_or_else(|| root.to_path_buf());
    if platform.starts_with("win32") {
        remove_windows_entries(&target_root, &launcher);
        spawn_windows_cleanup_helper(&target_root, data, remove_data)?;
    } else {
        remove_linux_entries();
        remove_root_sync(&target_root)?;
        if remove_data {
            remove_data_sync(data)?;
        }
    }
    Ok(true)
}

/// Backwards-compatible entry point: deleting data always requires explicit `assume_yes`.
pub fn uninstall(
    root: &Path,
    data: &Path,
    platform: &str,
    delete_data: bool,
    assume_yes: bool,
) -> Result<bool, String> {
    uninstall_with_options(root, data, platform, delete_data, assume_yes, false)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deletes_data_only_for_a_validated_penny_data_path() {
        assert!(validate_data_path(Path::new("/home/me/.local/share/Penny/data"), None).is_ok());
        assert!(
            validate_data_path(Path::new("C:\\Users\\Me\\AppData\\Roaming\\Penny\\data"), None)
                .is_ok()
        );
        assert!(validate_data_path(Path::new("/"), None).is_err());
        assert!(validate_data_path(Path::new("C:\\"), None).is_err());
        assert!(validate_data_path(Path::new("/home/me"), None).is_err());
        assert!(validate_data_path(Path::new("/tmp/not-penny/data"), None).is_err());
        assert!(validate_data_path(Path::new("/tmp/penny/data-evil"), None).is_err());
        // Overlapping install root and data root are refused.
        assert!(validate_data_path(
            Path::new("/home/me/.local/share/Penny/data"),
            Some(Path::new("/home/me/.local/share/Penny"))
        )
        .is_err());
    }

    #[test]
    fn refuses_to_uninstall_an_unrelated_non_empty_folder() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("unrelated");
        fs::create_dir_all(&root).unwrap();
        fs::write(root.join("notes.txt"), "keep").unwrap();
        assert!(validate_uninstall_root(&root, "linux-x64", true).is_err());
    }

    #[test]
    fn deleting_data_removes_the_whole_penny_app_data_folder() {
        let dir = tempfile::tempdir().unwrap();
        let app = dir.path().join("Penny");
        let data = app.join("data");
        fs::create_dir_all(&data).unwrap();
        fs::write(data.join("penny.db"), "db").unwrap();
        fs::write(app.join("server.log"), "log").unwrap();
        fs::create_dir_all(app.join("Cache")).unwrap();
        fs::write(app.join("Cache").join("entry"), "cache").unwrap();
        remove_data_sync(&data).unwrap();
        assert!(!app.exists());
    }

    #[test]
    fn accepts_a_marked_install_root() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("Penny");
        fs::create_dir_all(&root).unwrap();
        fs::write(root.join(".penny-install.json"), "{}").unwrap();
        assert!(validate_uninstall_root(&root, "linux-x64", true).is_ok());
    }
}
