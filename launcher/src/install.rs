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
use crate::update::{download_component, fetch_latest_manifest, plan_update, UpdatePlan};

pub const REPO: &str = "Sergey-Bar/Penny";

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

fn component_dir_complete(root: &Path, version: &str, id: &str) -> bool {
    let dir = component_dir(root, version, id);
    if !dir.is_dir() {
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

/// Downloads every changed component (resumable, verified) and extracts the new version into
/// staging. Nothing outside staging/cache is modified.
pub fn stage_from_manifest(
    root: &Path,
    manifest: &Manifest,
    platform: &str,
    progress: &dyn Fn(Progress),
) -> Result<PathBuf, String> {
    let state = read_state(root);
    let mut plan = plan_update(manifest, platform, &state.components)?;
    // Reused components are trusted only when their installed directory is present and complete;
    // otherwise the component is downloaded again (repair).
    let mut downloads = plan.downloads.clone();
    let mut reused = Vec::new();
    for component in plan.reused.drain(..) {
        let complete = state
            .current
            .as_deref()
            .map(|current| component_dir_complete(root, current, &component.id))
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
        )?;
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
        } else if *id == "launcher" {
            // No previous launcher copy is reused from staging; the active binary stays in place.
            let archive = cache.join(&chosen.file);
            verify_component_file(&archive, &chosen.sha256, chosen.size)?;
            extract_archive(&archive, &destination, platform)?;
        } else {
            let current = state
                .current
                .clone()
                .ok_or_else(|| "no active version to reuse components from".to_string())?;
            let from = component_dir(root, &current, id);
            copy_dir(&from, &destination)?;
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

/// Writes `install.json` metadata used by the installers, Windows registry and About screen.
pub fn write_install_metadata(
    root: &Path,
    version: &str,
    platform: &str,
    manifest: &Manifest,
) -> Result<(), String> {
    let estimated: u64 = manifest.components.iter().map(|c| c.size).sum();
    let payload = serde_json::json!({
        "version": 1,
        "installedVersion": version,
        "platform": platform,
        "estimatedBytes": estimated,
        "installedAt": manifest.published_at,
    });
    let text = format!("{}\n", payload);
    let target = root.join("install.json");
    let temp = root.join(format!("install.json.tmp-{}", std::process::id()));
    fs::write(&temp, text).map_err(|error| error.to_string())?;
    crate::state::replace_file(&temp, &target).map_err(|error| error.to_string())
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
         Set-ItemProperty -Path $key -Name UninstallString -Value ('\"' + '{launcher}' + '\" --uninstall'); \
         Set-ItemProperty -Path $key -Name QuietUninstallString -Value ('\"' + '{launcher}' + '\" --uninstall --silent --yes')",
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

pub fn install_linux_shortcuts(
    install: &Path,
    launcher: &Path,
    version: &str,
) -> Result<(), String> {
    let home = std::env::var("HOME").unwrap_or_default();
    let apps = PathBuf::from(&home).join(".local/share/applications");
    fs::create_dir_all(&apps).map_err(|error| error.to_string())?;
    let entry = format!(
        "[Desktop Entry]\nType=Application\nName=Penny\nComment=Private household finance\nExec=\"{}\"\nPath={}\nIcon={}\nTerminal=false\nCategories=Finance;\nX-Penny-Version={}\n",
        launcher.display(),
        install.display(),
        install.join("icon.png").display(),
        version,
    );
    fs::write(apps.join("penny.desktop"), entry).map_err(|error| error.to_string())?;
    let uninstall = format!(
        "[Desktop Entry]\nType=Application\nName=Uninstall Penny\nExec=\"{}\" --uninstall\nIcon={}\nTerminal=true\nCategories=Finance;\n",
        launcher.display(),
        install.join("icon.png").display(),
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

/// Downloads the latest signed manifest and stages an update/install, then installs the launcher
/// binary and shortcuts. The active version stays untouched until the shell reports ready.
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
    let state = read_state(root);
    let installed = state.current.clone().or_else(|| state.version.clone());
    if let Some(installed_version) = installed.as_deref() {
        if crate::manifest::version_is_newer(installed_version, &manifest.version) && !rebuild_existing {
            return Err(format!(
                "Installed version {installed_version} is newer than the latest published release {}. Penny will not downgrade automatically; keep the installed version or approve a downgrade explicitly.",
                manifest.version
            ));
        }
        if installed_version == manifest.version && !rebuild_existing {
            // Repair missing or damaged files of the installed version by staging it again.
            if crate::app::version_is_complete(root, installed_version) {
                return Ok(manifest);
            }
        }
    }
    let staged = stage_from_manifest(root, &manifest, platform, progress)?;
    let version_dir = crate::state::version_dir(root, &manifest.version);
    let launcher = install_launcher_binary(root, &version_dir, platform)?;
    stage_install_state(root, &staged, &manifest)?;
    write_install_metadata(root, &manifest.version, platform, &manifest)?;
    let estimated: u64 = manifest.components.iter().map(|c| c.size).sum();
    if platform.starts_with("win32") {
        install_windows_shortcuts(root, &launcher, &manifest.version, estimated)?;
    } else {
        install_linux_shortcuts(root, &launcher, &manifest.version)?;
    }
    // Clean the download cache after a successful install; the active/previous version dirs stay.
    let _ = fs::remove_dir_all(cache_dir(root));
    let _ = fs::remove_dir_all(staging_dir(root, &manifest.version));
    Ok(manifest)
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
    progress(Progress {
        phase: "checking",
        component: "manifest".into(),
        current: 0,
        total: 1,
        message: "Checking the latest release and signature".into(),
    });
    let manifest = fetch_latest_manifest(REPO, RELEASE_PUBLIC_KEY_B64)?;
    let current_launcher = env!("CARGO_PKG_VERSION");
    if crate::manifest::version_is_newer(&manifest.min_launcher, current_launcher) {
        return Err(format!(
            "This release needs a newer Penny installer (launcher {} or newer). Download and run the latest thin installer; your data stays.",
            manifest.min_launcher
        ));
    }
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
    migrate_legacy_linux_install(platform, root)?;
    let result = install_latest(root, platform, opts.repair || opts.force_run, &|event| {
        if !cancelled.load(Ordering::SeqCst) {
            progress(event);
        }
    })?;
    if cancelled.load(Ordering::SeqCst) {
        let mut cleaned = read_state(root);
        if cleaned.pending.as_ref().map(|p| p.version.as_str()) == Some(result.version.as_str()) {
            cleaned.pending = None;
            let _ = write_state_atomic(root, &cleaned);
        }
        let dir = crate::state::version_dir(root, &result.version);
        if dir.exists() && read_state(root).current.as_deref() != Some(result.version.as_str()) {
            let _ = fs::remove_dir_all(dir);
        }
        return Ok(InstallResult::Cancelled);
    }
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
