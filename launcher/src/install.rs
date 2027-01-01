//! Shared installation primitives for the installer and the launcher: platform checks, disk
//! preflight, component download + verification, staging, installation of the launcher binary and
//! install-state writes. Everything is fail-closed: a partial download or a failed verification
//! never replaces the working version or touches user data.
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use crate::archive::extract_archive;
use crate::manifest::{verify_component_file, Component, Manifest, RELEASE_PUBLIC_KEY_B64};
use crate::paths::{cache_dir, component_dir, data_dir, install_dir, staging_dir};
use crate::state::{
    read_state, stage_version, write_state_atomic, InstalledComponent, PendingUpdate, State,
};
use crate::update::{
    download_component, fetch_latest_manifest, fetch_latest_manifest_with_cancel, plan_update,
    UpdatePlan, CANCELLED,
};

pub const REPO: &str = "Sergey-Bar/Penny";
pub const INSTALL_MARKER: &str = ".penny-install.json";
pub const COMPONENT_STAMP: &str = ".penny-component.sha256";
pub const CANONICAL_INSTALLER_URL: &str =
    "https://github.com/Sergey-Bar/Penny/releases/tag/installer-v1";

pub fn platform_key() -> Result<String, String> {
    if cfg!(all(target_os = "windows", target_arch = "x86_64")) {
        Ok("win32-x64".into())
    } else if cfg!(all(target_os = "linux", target_arch = "x86_64")) {
        Ok("linux-x64".into())
    } else {
        Err("Penny desktop installers are supported only on Windows 10/11 x64 and Linux x64. On other systems use Docker or the source install.".into())
    }
}

pub fn env_map() -> BTreeMap<String, String> {
    std::env::vars().collect()
}

pub fn default_install_root(platform: &str) -> PathBuf {
    std::env::var("PENNY_INSTALL_DIR")
        .ok()
        .filter(|value| !value.trim().is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| install_dir(platform, &env_map()))
}

pub fn default_data_dir(platform: &str) -> PathBuf {
    data_dir(platform, &env_map())
}

/// Canonical, symlink-free form of a path even when it does not exist yet.
fn canonical_candidate(path: &Path) -> Result<PathBuf, String> {
    if path.exists() {
        return fs::canonicalize(path).map_err(|error| error.to_string());
    }
    let mut missing = Vec::new();
    let mut cursor = path.to_path_buf();
    loop {
        if cursor.exists() {
            let mut base = fs::canonicalize(&cursor).map_err(|error| error.to_string())?;
            for part in missing.iter().rev() {
                base.push(part);
            }
            return Ok(base);
        }
        match cursor.file_name() {
            Some(name) => {
                missing.push(name.to_os_string());
                cursor.pop();
            }
            None => return Err(format!("cannot resolve path: {}", path.display())),
        }
    }
}

/// True when the directory contains the persistent Penny ownership marker.
pub fn has_install_marker(root: &Path) -> bool {
    root.join(INSTALL_MARKER).is_file()
}

/// Reads the recorded install root from `.penny-install.json`, if present and valid.
pub fn recorded_install_root(root: &Path) -> Option<PathBuf> {
    let text = fs::read_to_string(root.join(INSTALL_MARKER)).ok()?;
    let value: serde_json::Value = serde_json::from_str(&text).ok()?;
    let recorded = value.get("installRoot")?.as_str()?;
    if recorded.trim().is_empty() {
        return None;
    }
    Some(PathBuf::from(recorded))
}

/// Rejects install roots that must never be created, replaced or recursively deleted: filesystem
/// roots, home, the data root or any overlap with it, symlinks, and unrelated non-empty folders.
pub fn validate_install_root(root: &Path, platform: &str) -> Result<(), String> {
    if root.as_os_str().is_empty() {
        return Err("installing needs an install folder".into());
    }
    if let Ok(meta) = fs::symlink_metadata(root) {
        if meta.file_type().is_symlink() {
            return Err(format!(
                "refusing to install into a symlink: {}",
                root.display()
            ));
        }
        if !meta.is_dir() {
            return Err(format!("install path is not a folder: {}", root.display()));
        }
    }
    let canonical = canonical_candidate(root)?;
    let parent_count = canonical.components().count();
    if parent_count <= 1 {
        return Err("refusing to install into a filesystem root".into());
    }
    let envs = env_map();
    let mut home_candidates = Vec::new();
    if let Some(home) = envs.get("HOME").filter(|value| !value.is_empty()) {
        home_candidates.push(PathBuf::from(home));
    }
    if let Some(profile) = envs.get("USERPROFILE").filter(|value| !value.is_empty()) {
        home_candidates.push(PathBuf::from(profile));
    }
    let data = canonical_candidate(&data_dir(platform, &envs))?;
    if canonical == data || canonical.starts_with(&data) || data.starts_with(&canonical) {
        return Err(format!(
            "the install folder {} overlaps the user data folder {}; choose a separate folder",
            root.display(),
            data.display()
        ));
    }
    for home in home_candidates {
        let home = canonical_candidate(&home)?;
        if canonical == home || home.starts_with(&canonical) {
            return Err(format!(
                "refusing to install into the home folder or a parent of it: {}",
                root.display()
            ));
        }
    }
    if root.exists() {
        let non_empty = fs::read_dir(root)
            .map_err(|error| error.to_string())?
            .next()
            .is_some();
        if non_empty
            && !has_install_marker(root)
            && !root.join("state.json").is_file()
            && !root.join("install.json").is_file()
            && !legacy_install_present(root, platform)
        {
            return Err(format!(
                "the folder {} is not empty and is not a Penny installation; choose a new or empty folder",
                root.display()
            ));
        }
    }
    Ok(())
}

/// Estimated disk need for a download set plus extraction and a pre-migration backup.
pub fn required_free_bytes(download_bytes: u64) -> u64 {
    download_bytes
        .saturating_mul(2)
        .saturating_add(512 * 1024 * 1024)
}

pub fn check_free_space(target: &Path, download_bytes: u64) -> Result<(), String> {
    let nearest = if target.exists() {
        target.to_path_buf()
    } else {
        let mut cursor = target.to_path_buf();
        while !cursor.exists() {
            if !cursor.pop() {
                break;
            }
        }
        cursor
    };
    let available = fs2::available_space(&nearest).map_err(|error| error.to_string())?;
    let needed = required_free_bytes(download_bytes);
    if available < needed {
        return Err(format!(
            "Not enough free disk space: {:.1} GB needed, {:.1} GB available in {}",
            needed as f64 / 1_073_741_824.0,
            available as f64 / 1_073_741_824.0,
            nearest.display()
        ));
    }
    Ok(())
}

#[derive(Debug, Clone)]
pub struct Progress {
    pub phase: &'static str,
    pub component: String,
    pub current: u64,
    pub total: u64,
    pub message: String,
}

impl Progress {
    pub fn fraction(&self) -> f32 {
        if self.total == 0 {
            0.0
        } else {
            (self.current.min(self.total) as f64 / self.total as f64) as f32
        }
    }
}

fn total_download_bytes(plan: &UpdatePlan) -> u64 {
    plan.downloads.iter().map(|component| component.size).sum()
}

fn component_dir_complete(root: &Path, version: &str, id: &str, expected_sha: &str) -> bool {
    let dir = component_dir(root, version, id);
    if !dir.is_dir() {
        return false;
    }
    let stamp = dir.join(COMPONENT_STAMP);
    let stamp_ok = fs::read_to_string(&stamp)
        .map(|value| value.trim().eq_ignore_ascii_case(expected_sha))
        .unwrap_or(false);
    if !stamp_ok {
        return false;
    }
    match id {
        "desktop" => dir.join("main.cjs").exists(),
        "server" => dir.join("server.js").exists(),
        "postgres" => dir.join("bin").exists(),
        "launcher" => {
            let name = if cfg!(windows) {
                "penny-launcher.exe"
            } else {
                "penny-launcher"
            };
            dir.join(name).exists()
        }
        "runtime" => dir.exists(),
        _ => false,
    }
}

fn write_component_stamp(destination: &Path, sha256: &str) {
    let _ = fs::write(
        destination.join(COMPONENT_STAMP),
        format!("{}\n", sha256.to_ascii_lowercase()),
    );
}

/// Downloads every changed component (resumable, verified) and extracts the new version into
/// staging. Nothing outside staging/cache is modified. `force_redownload` skips reuse (repair).
pub fn stage_from_manifest(
    root: &Path,
    manifest: &Manifest,
    platform: &str,
    force_redownload: bool,
    progress: &dyn Fn(Progress),
    cancel: &dyn Fn() -> bool,
) -> Result<PathBuf, String> {
    if cancel() {
        return Err(CANCELLED.into());
    }
    let state = read_state(root);
    let mut plan = plan_update(manifest, platform, &state.components)?;
    // Reused components are trusted only when their installed directory carries the expected
    // signed component stamp and expected files; otherwise the component is downloaded again.
    let mut downloads = plan.downloads.clone();
    let mut reused = Vec::new();
    for component in plan.reused.drain(..) {
        let complete = !force_redownload
            && state
                .current
                .as_deref()
                .map(|current| {
                    component_dir_complete(root, current, &component.id, &component.sha256)
                })
                .unwrap_or(false);
        if complete {
            reused.push(component);
        } else {
            downloads.push(component);
        }
    }
    plan.reused = reused;
    plan.downloads = downloads;
    let total_bytes = total_download_bytes(&plan);
    check_free_space(root, total_bytes)?;
    let cache = cache_dir(root);
    let mut done_bytes = 0u64;
    for component in &plan.downloads {
        if cancel() {
            return Err(CANCELLED.into());
        }
        let label = component.id.clone();
        let base = done_bytes;
        let last = std::cell::Cell::new(0u64);
        download_component(
            REPO,
            &manifest.tag,
            component,
            &cache,
            Some(&|downloaded, _| {
                // Throttle callbacks to meaningful byte steps.
                if downloaded.saturating_sub(last.get()) >= 256 * 1024
                    || downloaded == component.size
                {
                    last.set(downloaded);
                    progress(Progress {
                        phase: "downloading",
                        component: label.clone(),
                        current: base + downloaded,
                        total: total_bytes,
                        message: format!("Downloading {}", component.id),
                    });
                }
            }),
            cancel,
        )?;
        if cancel() {
            return Err(CANCELLED.into());
        }
        verify_component_file(
            &cache.join(&component.file),
            &component.sha256,
            component.size,
        )?;
        done_bytes += component.size;
        progress(Progress {
            phase: "verifying",
            component: component.id.clone(),
            current: done_bytes,
            total: total_bytes,
            message: format!("Verified {}", component.id),
        });
    }
    let staging = staging_dir(root, &manifest.version);
    check_free_space(root, total_bytes)?;
    if staging.exists() {
        fs::remove_dir_all(&staging).map_err(|error| error.to_string())?;
    }
    fs::create_dir_all(&staging).map_err(|error| error.to_string())?;
    let total_components = crate::update::REQUIRED_COMPONENTS.len().max(1) as u64;
    for (index, id) in crate::update::REQUIRED_COMPONENTS.iter().enumerate() {
        if cancel() {
            let _ = fs::remove_dir_all(&staging);
            return Err(CANCELLED.into());
        }
        let chosen = manifest
            .components
            .iter()
            .find(|entry| entry.id == *id && entry.platform == platform)
            .ok_or_else(|| format!("missing component {id}"))?;
        let destination = staging.join(id);
        if let Some(downloaded) = plan.downloads.iter().find(|entry| entry.file == chosen.file) {
            let archive = cache.join(&downloaded.file);
            verify_component_file(&archive, &downloaded.sha256, downloaded.size)?;
            extract_archive(&archive, &destination, platform)?;
            write_component_stamp(&destination, &chosen.sha256);
        } else {
            let current = state
                .current
                .clone()
                .ok_or_else(|| "no active version to reuse components from".to_string())?;
            let from = component_dir(root, &current, id);
            copy_dir(&from, &destination)?;
            if !destination.join(COMPONENT_STAMP).is_file() {
                write_component_stamp(&destination, &chosen.sha256);
            }
        }
        progress(Progress {
            phase: "extracting",
            component: (*id).into(),
            current: (index as u64) + 1,
            total: total_components,
            message: format!("Extracting {id}"),
        });
    }
    Ok(staging)
}

pub fn copy_dir(from: &Path, to: &Path) -> Result<(), String> {
    if !from.exists() {
        return Err(format!("missing source directory {}", from.display()));
    }
    fs::create_dir_all(to).map_err(|error| error.to_string())?;
    for entry in fs::read_dir(from).map_err(|error| error.to_string())? {
        let entry = entry.map_err(|error| error.to_string())?;
        let source = entry.path();
        let target = to.join(entry.file_name());
        let metadata = fs::symlink_metadata(&source).map_err(|error| error.to_string())?;
        if metadata.file_type().is_symlink() {
            let link = fs::read_link(&source).map_err(|error| error.to_string())?;
            let _ = fs::remove_file(&target);
            let _ = fs::remove_dir_all(&target);
            #[cfg(unix)]
            {
                std::os::unix::fs::symlink(&link, &target).map_err(|error| error.to_string())?;
            }
            #[cfg(windows)]
            {
                let is_dir = fs::metadata(&source).map(|m| m.is_dir()).unwrap_or(false);
                let created = if is_dir {
                    std::os::windows::fs::symlink_dir(&link, &target)
                } else {
                    std::os::windows::fs::symlink_file(&link, &target)
                };
                if created.is_err() {
                    if is_dir {
                        copy_dir(&source, &target)?;
                    } else {
                        fs::copy(&source, &target).map_err(|error| error.to_string())?;
                    }
                }
            }
        } else if metadata.is_dir() {
            copy_dir(&source, &target)?;
        } else {
            fs::copy(&source, &target).map_err(|error| error.to_string())?;
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                let mode = metadata.permissions().mode();
                let _ = fs::set_permissions(&target, fs::Permissions::from_mode(mode));
            }
        }
    }
    Ok(())
}

pub fn launcher_file_name(platform: &str) -> &'static str {
    if platform.starts_with("win32") {
        "penny-launcher.exe"
    } else {
        "penny-launcher"
    }
}

/// Copies the extracted `launcher` component binary into the install root atomically.
pub fn install_launcher_binary(
    root: &Path,
    version_dir: &Path,
    platform: &str,
) -> Result<PathBuf, String> {
    let source = version_dir
        .join("launcher")
        .join(launcher_file_name(platform));
    if !source.exists() {
        return Err(format!("launcher component is missing {}", source.display()));
    }
    let target = root.join(launcher_file_name(platform));
    let temp = root.join(format!(
        "{}.tmp-{}",
        launcher_file_name(platform),
        std::process::id()
    ));
    fs::create_dir_all(root).map_err(|error| error.to_string())?;
    fs::copy(&source, &temp).map_err(|error| error.to_string())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&temp, fs::Permissions::from_mode(0o755))
            .map_err(|error| error.to_string())?;
    }
    crate::state::replace_file(&temp, &target).map_err(|error| {
        let _ = fs::remove_file(&temp);
        error.to_string()
    })?;
    Ok(target)
}

/// Writes an initial/updated state for a fresh install: `current` stays empty until the shell
/// reports ready, and `pending` carries the new set. On an already-installed version the current
/// set is kept and only verified/pending state is refreshed.
pub fn stage_install_state(root: &Path, staged: &Path, manifest: &Manifest) -> Result<State, String> {
    stage_version(root, staged, manifest)
}

/// Writes the persistent ownership marker (`.penny-install.json`), `install.json` metadata used by
/// the installers, Windows registry, uninstall validation and About screen, and records the actual
/// chosen install root so uninstall targets it instead of the default path.
pub fn write_install_metadata(
    root: &Path,
    version: &str,
    platform: &str,
    manifest: &Manifest,
) -> Result<(), String> {
    let estimated: u64 = manifest.components.iter().map(|c| c.size).sum();
    let canonical_root = fs::canonicalize(root).unwrap_or_else(|_| root.to_path_buf());
    let marker = serde_json::json!({
        "schema": 1,
        "product": "Penny",
        "platform": platform,
        "installRoot": canonical_root.display().to_string(),
        "installedVersion": version,
        "installedAt": manifest.published_at,
    });
    let payload = serde_json::json!({
        "version": 1,
        "installedVersion": version,
        "platform": platform,
        "installRoot": canonical_root.display().to_string(),
        "estimatedBytes": estimated,
        "installedAt": manifest.published_at,
    });
    for (name, value) in [(INSTALL_MARKER, &marker), ("install.json", &payload)] {
        let text = format!("{}\n", value);
        let target = root.join(name);
        let temp = root.join(format!("{name}.tmp-{}", std::process::id()));
        fs::write(&temp, text).map_err(|error| error.to_string())?;
        crate::state::replace_file(&temp, &target).map_err(|error| error.to_string())?;
    }
    Ok(())
}

pub fn windows_registry_script(
    install: &Path,
    launcher: &Path,
    version: &str,
    estimated_bytes: u64,
) -> String {
    let escape = |value: &str| value.replace('\'', "''");
    let started = install.join("Penny.exe").exists() || install.join("electron.exe").exists();
    let icon = if started {
        launcher.display().to_string()
    } else {
        launcher.display().to_string()
    };
    format!(
        "$ErrorActionPreference='Stop'; \
         $start=[Environment]::GetFolderPath('StartMenu') + '\\Programs'; \
         $shell=New-Object -ComObject WScript.Shell; \
         New-Item -ItemType Directory -Force -Path $start | Out-Null; \
         $lnk=$shell.CreateShortcut((Join-Path $start 'Penny.lnk')); \
         $lnk.TargetPath='{launcher}'; $lnk.WorkingDirectory='{install}'; $lnk.IconLocation='{icon}'; $lnk.Save(); \
         $desk=[Environment]::GetFolderPath('Desktop'); \
         $lnk2=$shell.CreateShortcut((Join-Path $desk 'Penny.lnk')); \
         $lnk2.TargetPath='{launcher}'; $lnk2.WorkingDirectory='{install}'; $lnk2.IconLocation='{icon}'; $lnk2.Save(); \
         $key='HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Penny'; \
         New-Item -Path $key -Force | Out-Null; \
         Set-ItemProperty -Path $key -Name DisplayName -Value 'Penny'; \
         Set-ItemProperty -Path $key -Name DisplayVersion -Value '{version}'; \
         Set-ItemProperty -Path $key -Name Publisher -Value 'Penny'; \
         Set-ItemProperty -Path $key -Name InstallLocation -Value '{install}'; \
         Set-ItemProperty -Path $key -Name DisplayIcon -Value '{icon}'; \
         Set-ItemProperty -Path $key -Name EstimatedSize -Value ([int](({size}) / 1024)); \
         Set-ItemProperty -Path $key -Name UninstallString -Value ('\"' + '{launcher}' + '\" --uninstall --install-dir=\"' + '{install}' + '\"'); \
         Set-ItemProperty -Path $key -Name QuietUninstallString -Value ('\"' + '{launcher}' + '\" --uninstall --install-dir=\"' + '{install}' + '\" --delete-data --yes --silent')",
        launcher = escape(&launcher.display().to_string()),
        install = escape(&install.display().to_string()),
        icon = escape(&icon),
        version = escape(version),
        size = estimated_bytes,
    )
}

pub fn install_windows_shortcuts(
    install: &Path,
    launcher: &Path,
    version: &str,
    estimated_bytes: u64,
) -> Result<(), String> {
    let script = windows_registry_script(install, launcher, version, estimated_bytes);
    let status = Command::new("powershell")
        .arg("-NoProfile")
        .arg("-ExecutionPolicy")
        .arg("Bypass")
        .arg("-Command")
        .arg(&script)
        .status()
        .map_err(|error| error.to_string())?;
    if !status.success() {
        return Err("creating Windows shortcuts and uninstall registration failed".into());
    }
    Ok(())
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

fn desktop_quote(value: &str) -> String {
    let escaped = value
        .replace('\\', "\\\\")
        .replace('"', "\\\"")
        .replace('`', "\\`")
        .replace('$', "\\$");
    format!("\"{escaped}\"")
}

/// Copies a real icon file into the install root when the staged desktop component ships one.
fn install_linux_icon(root: &Path, version_dir: &Path) {
    let candidates = [
        version_dir.join("desktop").join("icon.png"),
        version_dir.join("desktop").join("assets").join("icon.png"),
        version_dir.join("desktop").join("build").join("icon.png"),
    ];
    for source in candidates {
        if source.is_file() {
            let target = root.join("icon.png");
            if fs::copy(&source, &target).is_ok() {
                #[cfg(unix)]
                {
                    use std::os::unix::fs::PermissionsExt;
                    let _ = fs::set_permissions(&target, fs::Permissions::from_mode(0o644));
                }
            }
            return;
        }
    }
}

pub fn install_linux_shortcuts(
    install: &Path,
    launcher: &Path,
    version: &str,
) -> Result<(), String> {
    let apps = xdg_data_dir().join("applications");
    fs::create_dir_all(&apps).map_err(|error| error.to_string())?;
    let icon = install.join("icon.png");
    let icon_line = if icon.is_file() {
        format!("Icon={}\n", icon.display())
    } else {
        String::new()
    };
    let exec = desktop_quote(&launcher.display().to_string());
    let entry = format!(
        "[Desktop Entry]\nType=Application\nName=Penny\nComment=Private household finance\nExec={exec}\nPath={}\n{icon_line}Terminal=false\nCategories=Finance;\nX-Penny-Version={version}\nX-Penny-Install-Dir={}\n",
        install.display(),
        install.display(),
    );
    fs::write(apps.join("penny.desktop"), entry).map_err(|error| error.to_string())?;
    let uninstall = format!(
        "[Desktop Entry]\nType=Application\nName=Uninstall Penny\nExec={exec} --uninstall\n{icon_line}Terminal=true\nCategories=Finance;\n",
        exec = exec,
    );
    fs::write(apps.join("penny-uninstall.desktop"), uninstall)
        .map_err(|error| error.to_string())?;
    Ok(())
}

/// Moves the experimental Linux install files out of `~/.local/share/Penny` into the new install
/// root without touching `data/`. Returns true when something was moved.
pub fn migrate_legacy_linux_install(platform: &str, root: &Path) -> Result<bool, String> {
    let Some(legacy) = crate::paths::legacy_install_dir(platform, &env_map()) else {
        return Ok(false);
    };
    if legacy == root || !legacy.exists() {
        return Ok(false);
    }
    let mut moved = false;
    for name in ["versions", "cache", "staging", "state.json", "install.json"] {
        let source = legacy.join(name);
        if !source.exists() {
            continue;
        }
        fs::create_dir_all(root).map_err(|error| error.to_string())?;
        let target = root.join(name);
        let _ = fs::remove_dir_all(&target);
        let _ = fs::remove_file(&target);
        fs::rename(&source, &target).map_err(|error| error.to_string())?;
        moved = true;
    }
    Ok(moved)
}

/// Installs a manifest that has already been fetched and verified (the installer path), or fetches
/// the latest one first (the launcher's fresh-install path). The active version stays untouched until
/// the shell reports ready. `force_redownload` is the repair path: it re-downloads and re-extracts
/// every component and verifies the installed files instead of reusing directories.
pub fn install_manifest(
    root: &Path,
    platform: &str,
    manifest: &Manifest,
    force_redownload: bool,
    allow_downgrade: bool,
    progress: &dyn Fn(Progress),
    cancel: &dyn Fn() -> bool,
) -> Result<Manifest, String> {
    if cancel() {
        return Err(CANCELLED.into());
    }
    let state = read_state(root);
    let installed = state.current.clone().or_else(|| state.version.clone());
    if let Some(installed_version) = installed.as_deref() {
        if crate::manifest::version_is_newer(installed_version, &manifest.version)
            && !force_redownload
            && !allow_downgrade
        {
            return Err(format!(
                "Installed version {installed_version} is newer than the latest published release {}. Penny will not downgrade automatically; keep the installed version or approve a downgrade explicitly.",
                manifest.version
            ));
        }
        if installed_version == manifest.version
            && !force_redownload
            && crate::app::version_is_complete(root, installed_version)
        {
            return Ok(manifest.clone());
        }
    }
    let staged = stage_from_manifest(
        root,
        manifest,
        platform,
        force_redownload,
        progress,
        cancel,
    )?;
    if cancel() {
        let _ = fs::remove_dir_all(&staged);
        return Err(CANCELLED.into());
    }
    // State is written atomically before the root launcher is replaced; staged becomes pending and
    // the active version stays until the shell reports ready.
    stage_install_state(root, &staged, manifest)?;
    let version_dir = crate::state::version_dir(root, &manifest.version);
    let launcher = install_launcher_binary(root, &version_dir, platform)?;
    write_install_metadata(root, &manifest.version, platform, manifest)?;
    let estimated: u64 = manifest.components.iter().map(|c| c.size).sum();
    if platform.starts_with("win32") {
        install_windows_shortcuts(root, &launcher, &manifest.version, estimated)?;
    } else {
        install_linux_icon(root, &version_dir);
        install_linux_shortcuts(root, &launcher, &manifest.version)?;
    }
    // Clean the download cache after a successful install; the active/previous version dirs stay.
    let _ = fs::remove_dir_all(cache_dir(root));
    let _ = fs::remove_dir_all(staging_dir(root, &manifest.version));
    Ok(manifest.clone())
}

/// Fetches the latest signed manifest and installs it. Used by the launcher when no state exists.
pub fn install_latest(
    root: &Path,
    platform: &str,
    rebuild_existing: bool,
    progress: &dyn Fn(Progress),
) -> Result<Manifest, String> {
    progress(Progress {
        phase: "checking",
        component: "manifest".into(),
        current: 0,
        total: 1,
        message: "Checking the latest release".into(),
    });
    let manifest = fetch_latest_manifest(REPO, RELEASE_PUBLIC_KEY_B64)?;
    install_manifest(
        root,
        platform,
        &manifest,
        rebuild_existing,
        false,
        progress,
        &|| false,
    )
}

/// Refreshes `install.json`, `.penny-install.json`, registry `DisplayVersion`/size and desktop
/// entries after a version promotion, without touching components or user data.
pub fn refresh_install_integration(root: &Path, version: &str, platform: &str) -> Result<(), String> {
    let install_text = fs::read_to_string(root.join("install.json")).unwrap_or_default();
    let existing: serde_json::Value = serde_json::from_str(&install_text).unwrap_or_default();
    let estimated = existing
        .get("estimatedBytes")
        .and_then(|value| value.as_u64())
        .unwrap_or(0);
    let installed_at = existing
        .get("installedAt")
        .and_then(|value| value.as_str())
        .unwrap_or("")
        .to_string();
    let canonical_root = fs::canonicalize(root).unwrap_or_else(|_| root.to_path_buf());
    let marker = serde_json::json!({
        "schema": 1,
        "product": "Penny",
        "platform": platform,
        "installRoot": canonical_root.display().to_string(),
        "installedVersion": version,
        "installedAt": installed_at,
    });
    let payload = serde_json::json!({
        "version": 1,
        "installedVersion": version,
        "platform": platform,
        "installRoot": canonical_root.display().to_string(),
        "estimatedBytes": estimated,
        "installedAt": installed_at,
    });
    for (name, value) in [(INSTALL_MARKER, &marker), ("install.json", &payload)] {
        let target = root.join(name);
        let temp = root.join(format!("{name}.tmp-{}", std::process::id()));
        fs::write(&temp, format!("{}\n", value)).map_err(|error| error.to_string())?;
        crate::state::replace_file(&temp, &target).map_err(|error| error.to_string())?;
    }
    let launcher = root.join(launcher_file_name(platform));
    if !launcher.exists() {
        return Ok(());
    }
    if platform.starts_with("win32") {
        install_windows_shortcuts(root, &launcher, version, estimated)
    } else {
        let version_dir = root.join("versions").join(version);
        install_linux_icon(root, &version_dir);
        install_linux_shortcuts(root, &launcher, version)
    }
}

/// Used by the bootstrapper when no state exists yet: creates a minimal state with the manifest
/// pending so the launcher can start it and promote it only after it reports ready.
pub fn bootstrap_state(root: &Path, manifest: &Manifest) -> Result<State, String> {
    let mut state = read_state(root);
    let components: Vec<InstalledComponent> = manifest
        .components
        .iter()
        .map(|component| InstalledComponent {
            id: component.id.clone(),
            platform: component.platform.clone(),
            version: component.version.clone(),
            sha256: component.sha256.clone(),
        })
        .collect();
    if state.current.is_none() {
        state.pending = Some(PendingUpdate {
            version: manifest.version.clone(),
            previous: None,
            db_schema_max: manifest.db_schema.max,
            previous_db_schema_max: 0,
            previous_components: Vec::new(),
            components,
            attempts: 0,
            migration_started: false,
        });
        write_state_atomic(root, &state)?;
    }
    Ok(state)
}

pub fn component_for<'a>(manifest: &'a Manifest, id: &str, platform: &str) -> Option<&'a Component> {
    manifest
        .components
        .iter()
        .find(|entry| entry.id == id && entry.platform == platform)
}

#[derive(Debug, Clone)]
pub struct InstallOptions {
    pub silent: bool,
    pub repair: bool,
    pub downgrade: bool,
    pub force_run: bool,
    pub launch: bool,
}

#[derive(Debug, Clone)]
pub enum InstallResult {
    Installed { version: String, launcher: PathBuf },
    UpToDate { version: String, launcher: PathBuf },
    KeptNewer { installed: String, latest: String },
    Cancelled,
}

/// Removes files that belong to the legacy full NSIS/Electron installer once the new thin layout is
/// in place. User data lives outside the install root and is never touched here.
pub fn cleanup_legacy_installer_files(root: &Path, platform: &str) {
    if !platform.starts_with("win32") {
        return;
    }
    for name in [
        "Uninstall Penny.exe",
        "Uninstall Penny.exe.uninstall",
        "Penny.exe",
        "electron.exe",
        "resources",
        "locales",
        "chrome_100_percent.pak",
        "chrome_200_percent.pak",
        "d3dcompiler_47.dll",
        "ffmpeg.dll",
        "icudtl.dat",
        "libEGL.dll",
        "libGLESv2.dll",
        "snapshot_blob.bin",
        "v8_context_snapshot.bin",
        "vk_swiftshader.dll",
        "vk_swiftshader_icd.json",
        "vulkan-1.dll",
    ] {
        let path = root.join(name);
        if path.is_dir() {
            let _ = fs::remove_dir_all(path);
        } else if path.exists() {
            let _ = fs::remove_file(path);
        }
    }
}

/// True when the install root still contains recognised files from the old full NSIS installer.
pub fn legacy_install_present(root: &Path, platform: &str) -> bool {
    if !platform.starts_with("win32") {
        return false;
    }
    root.join("Uninstall Penny.exe").exists() || root.join("resources/app.asar").exists()
}

/// Runs the installer: always reads the latest signed manifest at run time, refuses an automatic
/// downgrade, stages the new version, installs the launcher and shortcuts, and never deletes the
/// installer file or touches user data.
pub fn run_install(
    root: &Path,
    platform: &str,
    opts: &InstallOptions,
    progress: &dyn Fn(Progress),
    cancelled: &std::sync::atomic::AtomicBool,
) -> Result<InstallResult, String> {
    use std::sync::atomic::Ordering;
    if cancelled.load(Ordering::SeqCst) {
        return Ok(InstallResult::Cancelled);
    }
    let cancel = || cancelled.load(Ordering::SeqCst);
    progress(Progress {
        phase: "checking",
        component: "manifest".into(),
        current: 0,
        total: 1,
        message: "Checking the latest release and signature".into(),
    });
    let manifest = match fetch_latest_manifest_with_cancel(REPO, RELEASE_PUBLIC_KEY_B64, &cancel) {
        Ok(manifest) => manifest,
        Err(error) if error == CANCELLED || cancel() => return Ok(InstallResult::Cancelled),
        Err(error) => return Err(error),
    };
    // The fixed installer must not block on `minLauncher`: the installed launcher enforces it and
    // points back to the canonical installer page when a newer launcher is required.
    if cancelled.load(Ordering::SeqCst) {
        return Ok(InstallResult::Cancelled);
    }
    // Validate the install root before creating or mutating anything: empty/new folders or verified
    // Penny installs only, never root/home/symlink/data overlaps or unrelated folders.
    validate_install_root(root, platform)?;
    // One launcher/updater at a time: refuse to overwrite a running Penny's files or state.
    fs::create_dir_all(root).map_err(|error| format!("Cannot create {}: {error}", root.display()))?;
    let probe = root.join(format!(".penny-write-test-{}", std::process::id()));
    fs::write(&probe, b"ok").map_err(|error| {
        format!(
            "Cannot write to the install folder {}: {error}. Choose a folder you can write to.",
            root.display()
        )
    })?;
    let _ = fs::remove_file(&probe);
    let lock_path = root.join("launcher.lock");
    let lock_file = fs::OpenOptions::new()
        .create(true)
        .write(true)
        .truncate(false)
        .open(&lock_path)
        .map_err(|error| format!("Cannot open install lock: {error}"))?;
    if fs2::FileExt::try_lock_exclusive(&lock_file).is_err() {
        return Err(
            "Penny is already running. Close Penny and try again; nothing was changed.".into(),
        );
    }
    // A legacy NSIS install may still be running; close it before replacing recognised files.
    if crate::install::legacy_install_present(root, platform) {
        crate::uninstall::stop_penny(root, &default_data_dir(platform))?;
    }
    let state = read_state(root);
    let installed = state.current.clone().or_else(|| state.version.clone());
    if let Some(installed_version) = installed.as_deref() {
        if crate::manifest::version_is_newer(installed_version, &manifest.version) && !opts.downgrade
        {
            return Ok(InstallResult::KeptNewer {
                installed: installed_version.into(),
                latest: manifest.version.clone(),
            });
        }
    }
    let plan = plan_update(&manifest, platform, &state.components)?;
    let download_bytes: u64 = plan.downloads.iter().map(|c| c.size).sum();
    check_free_space(root, download_bytes)?;
    // The fail-closed pre-migration PostgreSQL backup lives on the data volume, not the install
    // volume, so both volumes need room before anything is downloaded or extracted.
    let data_root = default_data_dir(platform);
    let data_check = data_root
        .parent()
        .filter(|parent| parent.exists())
        .map(Path::to_path_buf)
        .unwrap_or(data_root);
    check_free_space(&data_check, download_bytes)?;
    migrate_legacy_linux_install(platform, root)?;
    let result = install_manifest(
        root,
        platform,
        &manifest,
        opts.repair,
        opts.downgrade,
        &|event| {
            progress(event);
        },
        &cancel,
    );
    if cancel() || result.as_ref().err().map(|e| e.as_str() == CANCELLED).unwrap_or(false) {
        // Cooperative cancel: remove staging/cache/pending for the candidate only; never touch the
        // active version or user data.
        let mut cleaned = read_state(root);
        if cleaned.pending.as_ref().map(|p| p.version.as_str()) == Some(manifest.version.as_str()) {
            cleaned.pending = None;
            let _ = write_state_atomic(root, &cleaned);
        }
        let dir = crate::state::version_dir(root, &manifest.version);
        if dir.exists() && read_state(root).current.as_deref() != Some(manifest.version.as_str()) {
            let _ = fs::remove_dir_all(dir);
        }
        let _ = fs::remove_dir_all(staging_dir(root, &manifest.version));
        let _ = fs::remove_dir_all(cache_dir(root));
        return Ok(InstallResult::Cancelled);
    }
    let result = result?;
    cleanup_legacy_installer_files(root, platform);
    let launcher = root.join(launcher_file_name(platform));
    let was_current = read_state(root).current.as_deref() == Some(result.version.as_str());
    Ok(if was_current {
        InstallResult::UpToDate {
            version: result.version,
            launcher,
        }
    } else {
        InstallResult::Installed {
            version: result.version,
            launcher,
        }
    })
}
