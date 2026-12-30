use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use crate::control::{
    shell_reports_ready, start_control_server, ControlState, GateState, UpdateStatus,
};
use crate::install::{
    env_map, install_latest, platform_key, stage_from_manifest, Progress, REPO,
};
use crate::manifest::{verify_component_file, version_is_newer, Manifest, RELEASE_PUBLIC_KEY_B64};
use crate::paths::{cache_dir, component_dir, data_dir, install_dir};
use crate::state::{
    abort_pending, mark_ready, read_state, rollback_decision, write_state_atomic, RollbackDecision,
};
use crate::update::{fetch_latest_manifest, plan_update};

fn runtime_executable(runtime_dir: &Path) -> PathBuf {
    if cfg!(target_os = "windows") {
        for name in ["Penny.exe", "electron.exe"] {
            let candidate = runtime_dir.join(name);
            if candidate.exists() {
                return candidate;
            }
        }
        runtime_dir.join("electron.exe")
    } else {
        runtime_dir.join("electron")
    }
}

/// True when the four runtime components of `version` exist with their expected files.
pub fn version_is_complete(root: &Path, version: &str) -> bool {
    let runtime = component_dir(root, version, "runtime");
    let desktop = component_dir(root, version, "desktop");
    let server = component_dir(root, version, "server");
    let postgres = component_dir(root, version, "postgres");
    runtime_executable(&runtime).exists()
        && desktop.join("main.cjs").exists()
        && server.join("server.js").exists()
        && postgres.join("bin").exists()
}

fn set_status(state: &ControlState, update: impl FnOnce(&mut UpdateStatus)) {
    if let Ok(mut status) = state.status.lock() {
        update(&mut status);
    }
}

/// Surfaces a fatal launcher error to the person instead of exiting silently from a windowless
/// binary, and appends it to `%APPDATA%/Penny/launcher.log` for support.
pub fn report_error(message: &str) {
    eprintln!("Penny launcher: {message}");
    let platform = platform_key().unwrap_or_else(|_| "win32-x64".into());
    let envs = env_map();
    if let Some(dir) = data_dir(&platform, &envs)
        .parent()
        .map(Path::to_path_buf)
    {
        let _ = fs::create_dir_all(&dir);
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|value| value.as_secs())
            .unwrap_or(0);
        if let Ok(handle) = fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(dir.join("launcher.log"))
        {
            use std::io::Write;
            let mut handle = handle;
            let _ = writeln!(handle, "[{stamp}] {message}");
        }
    }
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK};
        let text: Vec<u16> = message.encode_utf16().chain(std::iter::once(0)).collect();
        let title: Vec<u16> = "Penny".encode_utf16().chain(std::iter::once(0)).collect();
        unsafe {
            MessageBoxW(
                std::ptr::null_mut(),
                text.as_ptr(),
                title.as_ptr(),
                MB_OK | MB_ICONERROR,
            );
        }
    }
}

fn apply_progress(state: &ControlState, manifest_version: Option<&str>, progress: &Progress) {
    set_status(state, |status| {
        status.phase = progress.phase.into();
        status.error = None;
        if let Some(version) = manifest_version {
            status.available = Some(version.into());
        }
        status.progress = Some(progress.fraction() as f64);
    });
}

/// Enforces the manifest's minimum launcher version and rejects downgrades of a newer install.
fn perform_update(
    root: &Path,
    control: &ControlState,
    rebuild: bool,
) -> Result<Manifest, String> {
    set_status(control, |status| {
        status.phase = "checking".into();
        status.error = None;
        status.progress = Some(0.0);
    });
    let manifest = fetch_latest_manifest(REPO, RELEASE_PUBLIC_KEY_B64)?;
    let state = read_state(root);
    let current_launcher = env!("CARGO_PKG_VERSION");
    if version_is_newer(&manifest.min_launcher, current_launcher) {
        return Err(format!(
                "This release needs a newer internal updater ({} or newer). Download the thin installer once from {} to repair it; your data stays. Updates afterwards are handled inside Penny.",
                manifest.min_launcher,
                crate::install::CANONICAL_INSTALLER_URL
        ));
    }
    if let Some(installed) = state.current.clone().or_else(|| state.version.clone()) {
        if version_is_newer(&installed, &manifest.version) && !rebuild {
            return Err(format!(
                "The installed version {installed} is newer than the latest published release {}. Penny will not downgrade automatically.",
                manifest.version
            ));
        }
        if installed == manifest.version && !rebuild && version_is_complete(root, &installed) {
            set_status(control, |status| {
                status.phase = "idle".into();
                status.available = None;
                status.restart_required = false;
            });
            return Ok(manifest);
        }
    }
    let platform = platform_key()?;
    let staged = stage_from_manifest(
        root,
        &manifest,
        &platform,
        rebuild,
        &|progress| apply_progress(control, Some(&manifest.version), &progress),
        &|| false,
    )?;
    crate::state::stage_version(root, &staged, &manifest)?;
    // Launcher self-update: download and verify the launcher component into a temp location. The
    // binary swap happens when the shell restarts (after it has closed), never while it is running.
    let plan = plan_update(&manifest, &platform, &state.components)?;
    if let Some(launcher) = plan.downloads.iter().find(|component| component.id == "launcher") {
        let archive = cache_dir(root).join(&launcher.file);
        verify_component_file(&archive, &launcher.sha256, launcher.size)?;
        let temp_binary = crate::self_update::extract_launcher_to_temp(&archive, &platform)?;
        if let Ok(mut pending) = control.pending_launcher.lock() {
            *pending = Some(temp_binary);
        }
    }
    set_status(control, |status| {
        status.phase = "ready".into();
        status.version = Some(manifest.version.clone());
        status.available = Some(manifest.version.clone());
        status.progress = Some(1.0);
        status.restart_required = true;
    });
    Ok(manifest)
}

fn launch_active(
    root: &Path,
    version: &str,
    control: &ControlState,
    port: u16,
    token: &str,
    require_backup: bool,
) -> Result<std::process::Child, String> {
    if !version_is_complete(root, version) {
        return Err(format!("version {version} is incomplete"));
    }
    let runtime = component_dir(root, version, "runtime");
    let desktop = component_dir(root, version, "desktop");
    let server = component_dir(root, version, "server");
    let postgres = component_dir(root, version, "postgres");
    let envs = env_map();
    let platform = platform_key()?;
    let data = data_dir(&platform, &envs);
    fs::create_dir_all(&data).map_err(|error| error.to_string())?;
    let executable = runtime_executable(&runtime);
    let mut command = Command::new(executable);
    command
        .arg(&desktop)
        .env_remove("ELECTRON_RUN_AS_NODE")
        .env("PENNY_APP_ROOT", root)
        .env("PENNY_INSTALL_DIR", root)
        .env("PENNY_SERVER_DIR", &server)
        .env("PENNY_POSTGRES_DIR", &postgres)
        .env("PENNY_DATA_DIR", &data)
        .env("PENNY_DESKTOP_VERSION", version)
        .env("PENNY_LAUNCHER_CONTROL", format!("http://127.0.0.1:{port}"))
        .env("PENNY_LAUNCHER_TOKEN", token)
        .env("PENNY_LAUNCHER_RUN_ID", &control.run_id)
        .env(
            "PENNY_REQUIRE_PRE_MIGRATION_BACKUP",
            if require_backup { "1" } else { "0" },
        );
    command
        .spawn()
        .map_err(|error| format!("failed to start Penny: {error}"))
}

fn wait_for_shell(
    child: &mut std::process::Child,
    control: &ControlState,
    version: &str,
    pending: bool,
) -> std::process::ExitStatus {
    loop {
        match child.try_wait() {
            Ok(Some(status)) => return status,
            Ok(None) => {
                let gate = control
                    .gate
                    .lock()
                    .map(|guard| guard.clone())
                    .unwrap_or_default();
                if gate.migration_started && pending {
                    if let Ok(root) = control.root.lock() {
                        let mut state = read_state(root.as_path());
                        if let Some(p) = state.pending.as_mut() {
                            if !p.migration_started {
                                p.migration_started = true;
                                let _ = write_state_atomic(root.as_path(), &state);
                            }
                        }
                    }
                }
                if pending && shell_reports_ready(&gate, version) {
                    // Promote as soon as the shell reports readiness; the app keeps running.
                    if let Ok(root) = control.root.lock() {
                        let _ = mark_ready(root.as_path(), version);
                        if let Ok(platform) = platform_key() {
                            let _ = crate::install::refresh_install_integration(
                                root.as_path(),
                                version,
                                &platform,
                            );
                        }
                    }
                }
                std::thread::sleep(Duration::from_millis(200));
            }
            Err(_) => {
                return child
                    .wait()
                    .unwrap_or_else(|_| std::process::ExitStatus::default());
            }
        }
    }
}

pub fn run(install_root: Option<PathBuf>) {
    let platform = match platform_key() {
        Ok(platform) => platform,
        Err(error) => {
            report_error(&error);
            std::process::exit(1);
        }
    };
    let executable = std::env::current_exe().unwrap_or_else(|_| PathBuf::from("."));
    let root = install_root
        .or_else(|| std::env::var("PENNY_INSTALL_DIR").ok().map(PathBuf::from))
        .unwrap_or_else(|| {
            let parent = executable.parent().map(Path::to_path_buf);
            match parent {
                Some(dir)
                    if dir.join("state.json").exists()
                        || dir.join("versions").exists()
                        || dir.join("install.json").exists() =>
                {
                    dir
                }
                _ => install_dir(&platform, &env_map()),
            }
        });
    if let Err(error) = fs::create_dir_all(&root) {
        report_error(&format!("Cannot create {}: {error}", root.display()));
        std::process::exit(1);
    }
    // Single-instance lock: only one launcher/updater may modify state, staging or the launcher
    // binary at a time.
    let lock_path = root.join("launcher.lock");
    let lock_file = match fs::OpenOptions::new()
        .create(true)
        .write(true)
        .truncate(false)
        .open(&lock_path)
    {
        Ok(file) => file,
        Err(error) => {
            report_error(&format!("Cannot open the Penny instance lock: {error}"));
            std::process::exit(1);
        }
    };
    if fs2::FileExt::try_lock_exclusive(&lock_file).is_err() {
        report_error("Penny is already running. Close the open Penny window and try again.");
        std::process::exit(0);
    }

    let token = format!(
        "{}{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|value| value.as_nanos())
            .unwrap_or(0)
    );
    let control = ControlState {
        token: token.clone(),
        run_id: format!("run-{}-{}", std::process::id(), token),
        gate: Arc::new(Mutex::new(GateState::default())),
        status: Arc::new(Mutex::new(UpdateStatus::default())),
        check_requested: Arc::new(Mutex::new(false)),
        restart_requested: Arc::new(Mutex::new(false)),
        pending_launcher: Arc::new(Mutex::new(None)),
        root: Arc::new(Mutex::new(root.clone())),
    };
    let (port, _server) = start_control_server(control.clone()).expect("control endpoint");

    // Automatic update checks requested by Electron are only honored when the shell is
    // interactive, unlocked and updates are enabled. Manual checks (Settings) are always honored.
    {
        let worker_control = control.clone();
        let worker_root = root.clone();
        std::thread::spawn(move || loop {
            std::thread::sleep(Duration::from_millis(300));
            let check = worker_control
                .check_requested
                .lock()
                .map(|mut flag| std::mem::replace(&mut *flag, false))
                .unwrap_or(false);
            if !check {
                continue;
            }
            if let Err(error) = perform_update(&worker_root, &worker_control, false) {
                let is_downgrade = error.contains("will not downgrade");
                set_status(&worker_control, |status| {
                    if is_downgrade {
                        status.phase = "idle".into();
                        status.error = Some(error);
                    } else {
                        status.phase = "error".into();
                        status.error = Some(error);
                    }
                });
            }
        });
    }

    let mut loop_guard = 0u32;
    loop {
        loop_guard += 1;
        if loop_guard > 20 {
            set_status(&control, |status| {
                status.phase = "error".into();
                status.error = Some("Penny restarted too many times without becoming ready".into());
            });
            std::process::exit(1);
        }
        let mut state = read_state(&root);
        if state.current.is_none() && state.pending.is_none() {
            // Fresh install or lost state: install from the signed latest manifest.
            set_status(&control, |status| {
                status.phase = "checking".into();
                status.error = None;
            });
            match install_latest(&root, &platform, false, &|progress| {
                apply_progress(&control, None, &progress)
            }) {
                Ok(_) => {
                    state = read_state(&root);
                    if state.pending.is_none() && state.current.is_some() {
                        // Already complete installation.
                    }
                }
                Err(error) => {
                    set_status(&control, |status| {
                        status.phase = "error".into();
                        status.error = Some(error.clone());
                    });
                    if !root.join(".penny-install.json").exists()
                        && !root.join("state.json").exists()
                    {
                        drop(lock_file);
                        let _ = fs::remove_file(root.join("launcher.lock"));
                    }
                    report_error(&format!(
                        "Penny could not install its components from GitHub: {error}"
                    ));
                    std::process::exit(1);
                }
            }
        }
        let pending = state.pending.clone();
        let version = pending
            .as_ref()
            .map(|p| p.version.clone())
            .or_else(|| state.current.clone());
        let Some(version) = version else {
            report_error("Penny has no installed version. Run the Penny installer to repair it.");
            std::process::exit(1);
        };
        let require_backup = pending
            .as_ref()
            .map(|p| p.previous.is_some() && p.db_schema_max > p.previous_db_schema_max)
            .unwrap_or(false);
        let started = Instant::now();
        let mut child = match launch_active(
            &root,
            &version,
            &control,
            port,
            &token,
            require_backup,
        ) {
            Ok(child) => child,
            Err(error) => {
                set_status(&control, |status| {
                    status.phase = "error".into();
                    status.error = Some(error.clone());
                });
                report_error(&error);
                std::process::exit(1);
            }
        };
        let exit_status = wait_for_shell(&mut child, &control, &version, pending.is_some());
        let gate = control
            .gate
            .lock()
            .map(|guard| guard.clone())
            .unwrap_or_default();
        let ready = shell_reports_ready(&gate, &version);
        if ready {
            if let Ok(marked) = mark_ready(&root, &version) {
                state = marked;
            }
            let _ = crate::install::refresh_install_integration(&root, &version, &platform);
        } else {
            state = read_state(&root);
        }
        let restart = control
            .restart_requested
            .lock()
            .map(|mut flag| std::mem::replace(&mut *flag, false))
            .unwrap_or(false);
        if pending.is_some() && !ready {
            let mut updated = state.clone();
            if let Some(p) = updated.pending.as_mut() {
                p.attempts += 1;
                if gate.migration_started {
                    p.migration_started = true;
                }
            }
            let attempts = updated.pending.as_ref().map(|p| p.attempts).unwrap_or(0);
            let new_schema = updated.pending.as_ref().map(|p| p.db_schema_max).unwrap_or(0);
            let previous = updated.pending.as_ref().and_then(|p| p.previous.clone());
            let previous_schema_max = updated
                .pending
                .as_ref()
                .map(|p| p.previous_db_schema_max)
                .unwrap_or(0);
            let migration_started = updated
                .pending
                .as_ref()
                .map(|p| p.migration_started)
                .unwrap_or(false);
            let decision = rollback_decision(
                false,
                previous.is_some(),
                attempts,
                new_schema,
                previous_schema_max,
                migration_started,
            );
            match decision {
                RollbackDecision::Rollback => {
                    let _ = abort_pending(&root, &version);
                    if previous.is_some() {
                        set_status(&control, |status| {
                            status.phase = "idle".into();
                            status.error = Some("The new version did not start; restored the previous version.".into());
                            status.restart_required = false;
                        });
                        continue;
                    }
                }
                RollbackDecision::RefuseRollbackForSchema => {
                    if let Ok(mut status) = control.status.lock() {
                        status.phase = "error".into();
                        status.error = Some(
                            "Rollback was not automatic because the database schema changed. Restore the verified pre-update backup; the previous version was not started.".into(),
                        );
                    }
                    let _ = write_state_atomic(&root, &updated);
                    std::process::exit(1);
                }
                RollbackDecision::StayOnNew => {
                    if previous.is_none() && started.elapsed() < Duration::from_secs(10) {
                        let _ = abort_pending(&root, &version);
                        if let Ok(mut status) = control.status.lock() {
                            status.phase = "error".into();
                            status.error = Some(format!(
                                "Penny {version} did not start (exit {:?}). Check the log in the data folder and run the installer again.",
                                exit_status.code()
                            ));
                        }
                        std::process::exit(1);
                    }
                    let _ = write_state_atomic(&root, &updated);
                }
            }
        }
        // A restart requested from Settings: swap the launcher binary when a self-update is
        // pending (the helper restarts the new launcher), otherwise launch the active/new version
        // again.
        if restart {
            if let Ok(mut pending_launcher) = control.pending_launcher.lock() {
                if let Some(new_binary) = pending_launcher.take() {
                    if let Err(error) = crate::self_update::schedule_launcher_swap(
                        &root,
                        &new_binary,
                        std::process::id(),
                    ) {
                        report_error(&format!("Self-update failed: {error}"));
                    } else {
                        std::process::exit(0);
                    }
                }
            }
            control.gate.lock().map(|mut gate| *gate = GateState::default()).ok();
            continue;
        }
        // A manual check requested from Settings while the app was open (or right after exit).
        let check = control
            .check_requested
            .lock()
            .map(|mut flag| std::mem::replace(&mut *flag, false))
            .unwrap_or(false);
        if check {
            match perform_update(&root, &control, false) {
                Ok(_) => {
                    if let Ok(mut pending_launcher) = control.pending_launcher.lock() {
                        if let Some(new_binary) = pending_launcher.take() {
                            if crate::self_update::schedule_launcher_swap(
                                &root,
                                &new_binary,
                                std::process::id(),
                            )
                            .is_ok()
                            {
                                std::process::exit(0);
                            }
                        }
                    }
                    continue;
                }
                Err(error) => set_status(&control, |status| {
                    status.phase = "error".into();
                    status.error = Some(error);
                }),
            }
        }
        let _ = exit_status;
        break;
    }
    // Drop the lock file handle implicitly at process exit.
    let _ = fs2::FileExt::unlock(&lock_file);
}
