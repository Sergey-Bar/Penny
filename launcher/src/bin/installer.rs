use std::collections::BTreeMap;
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use penny_launcher::paths::{app_data_dir, install_dir};

fn platform_key() -> String {
    let os = if cfg!(target_os = "windows") {
        "win32"
    } else if cfg!(target_os = "macos") {
        "darwin"
    } else {
        "linux"
    };
    let arch = if cfg!(target_arch = "aarch64") {
        "arm64"
    } else {
        "x64"
    };
    format!("{os}-{arch}")
}

fn env_map() -> BTreeMap<String, String> {
    env::vars().collect()
}

fn launcher_source() -> PathBuf {
    let exe = env::current_exe().unwrap_or_else(|_| PathBuf::from("penny-installer"));
    let dir = exe.parent().unwrap_or_else(|| Path::new("."));
    let sibling = if cfg!(target_os = "windows") {
        dir.join("penny-launcher.exe")
    } else {
        dir.join("penny-launcher")
    };
    // The release asset is only the installer file (Penny-Setup-<version>.exe). The installer binary
    // embeds the launcher module, so when no sibling launcher was shipped it installs itself under
    // the launcher name; shortcuts and install.json point at that copy.
    if sibling.exists() {
        sibling
    } else {
        exe
    }
}

fn windows_shortcut_script(install: &Path, launcher: &Path) -> String {
    let escaped_install = install.display().to_string().replace('\'', "''");
    let escaped_launcher = launcher.display().to_string().replace('\'', "''");
    format!(
        "$ErrorActionPreference='Stop'; \
         $start=[Environment]::GetFolderPath('StartMenu') + '\\Programs'; \
         $shell=New-Object -ComObject WScript.Shell; \
         $lnk=$shell.CreateShortcut((Join-Path $start 'Penny.lnk')); \
         $lnk.TargetPath='{escaped_launcher}'; $lnk.WorkingDirectory='{escaped_install}'; $lnk.Save(); \
         $desk=[Environment]::GetFolderPath('Desktop'); \
         $lnk2=$shell.CreateShortcut((Join-Path $desk 'Penny.lnk')); \
         $lnk2.TargetPath='{escaped_launcher}'; $lnk2.WorkingDirectory='{escaped_install}'; $lnk2.Save(); \
         $key='HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Penny'; \
         New-Item -Path $key -Force | Out-Null; \
         Set-ItemProperty -Path $key -Name DisplayName -Value 'Penny'; \
         Set-ItemProperty -Path $key -Name InstallLocation -Value '{escaped_install}'; \
         Set-ItemProperty -Path $key -Name UninstallString -Value ('\"' + '{escaped_launcher}' + '\" --uninstall')"
    )
}

fn install_linux_shortcut(install: &Path, launcher: &Path) -> Result<(), String> {
    let home = env::var("HOME").unwrap_or_default();
    let apps = PathBuf::from(&home).join(".local/share/applications");
    fs::create_dir_all(&apps).map_err(|error| error.to_string())?;
    let entry = format!(
        "[Desktop Entry]\nType=Application\nName=Penny\nExec=\"{}\"\nPath={}\nIcon={}\nTerminal=false\nCategories=Finance;\n",
        launcher.display(),
        install.display(),
        install.join("icon.png").display()
    );
    fs::write(apps.join("penny.desktop"), entry).map_err(|error| error.to_string())
}

fn install() -> Result<PathBuf, String> {
    let platform = platform_key();
    let envs = env_map();
    let target = env::var("PENNY_INSTALL_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| install_dir(&platform, &envs));
    fs::create_dir_all(&target).map_err(|error| error.to_string())?;
    let source = launcher_source();
    if !source.exists() {
        return Err(format!(
            "launcher binary is missing next to the installer: {}",
            source.display()
        ));
    }
    let launcher_name = if platform.starts_with("win32") {
        "penny-launcher.exe"
    } else {
        "penny-launcher"
    };
    let launcher = target.join(launcher_name);
    let current = env::current_exe().ok();
    if current.as_deref() != Some(launcher.as_path()) {
        fs::copy(&source, &launcher).map_err(|error| error.to_string())?;
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&launcher, fs::Permissions::from_mode(0o755));
    }
    fs::write(
        target.join("install.json"),
        format!(
            "{{\"version\":1,\"installedVersion\":\"{}\",\"platform\":\"{}\"}}\n",
            env!("CARGO_PKG_VERSION"),
            platform
        ),
    )
    .map_err(|error| error.to_string())?;
    let _ = app_data_dir(&platform, &envs);

    if platform.starts_with("win32") {
        let script = windows_shortcut_script(&target, &launcher);
        let status = Command::new("powershell")
            .arg("-NoProfile")
            .arg("-ExecutionPolicy")
            .arg("Bypass")
            .arg("-Command")
            .arg(&script)
            .status()
            .map_err(|error| error.to_string())?;
        if !status.success() {
            return Err("creating Windows shortcuts failed".into());
        }
    } else if platform.starts_with("linux") {
        install_linux_shortcut(&target, &launcher)?;
    }
    println!("Penny installed at {}", target.display());
    Ok(launcher)
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    let current = env::current_exe().unwrap_or_else(|_| PathBuf::from("penny-launcher"));
    let file_name = current
        .file_name()
        .map(|name| name.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    let running_as_launcher = file_name == "penny-launcher" || file_name == "penny-launcher.exe";
    if running_as_launcher && !args.iter().any(|arg| arg == "/S" || arg == "--install") {
        penny_launcher::app::run(None);
        return;
    }
    if args.iter().any(|arg| arg == "--uninstall") {
        let envs = env_map();
        let target = env::var("PENNY_INSTALL_DIR")
            .map(PathBuf::from)
            .unwrap_or_else(|_| install_dir(&platform_key(), &envs));
        println!("To uninstall Penny, close it and remove {}", target.display());
        println!("Your data in the Penny data folder is not deleted by the uninstaller.");
        return;
    }
    let silent = args.iter().any(|arg| arg == "/S" || arg == "--silent");
    let force_run = args.iter().any(|arg| arg == "--force-run");
    match install() {
        Ok(launcher) => {
            if !silent || force_run {
                if let Err(error) = Command::new(&launcher).spawn() {
                    eprintln!("Penny installer: could not start Penny: {error}");
                    std::process::exit(1);
                }
            }
        }
        Err(error) => {
            eprintln!("Penny installer: {error}");
            std::process::exit(1);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn windows_script_escapes_single_quotes() {
        let script = windows_shortcut_script(
            Path::new("C:/Users/O'Brien/AppData/Local/Programs/Penny"),
            Path::new("C:/Users/O'Brien/AppData/Local/Programs/Penny/penny-launcher.exe"),
        );
        assert!(script.contains("O''Brien"));
        assert!(script.contains("UninstallString"));
        assert!(script.contains("Penny.lnk"));
    }
}
