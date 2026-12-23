use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{Duration, Instant};

use crate::archive::extract_archive;
use crate::control::{gate_allows_check, start_control_server, ControlState, GateState, UpdateStatus};
use crate::manifest::{verify_component_file, RELEASE_PUBLIC_KEY_B64};
use crate::paths::{cache_dir, component_dir, data_dir, install_dir, staging_dir};
use crate::state::{
    commit_version, mark_ready, read_state, rollback_decision, write_state_atomic, PendingUpdate,
    RollbackDecision,
};
use crate::update::{download_component, fetch_manifest, plan_update};
use std::fs;
use std::sync::{Arc, Mutex};

const REPO: &str = "Sergey-Bar/Penny";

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

fn runtime_executable(runtime_dir: &Path) -> PathBuf {
    if cfg!(target_os = "windows") {
        for name in ["Penny.exe", "electron.exe"] {
            let candidate = runtime_dir.join(name);
            if candidate.exists() {
                return candidate;
            }
        }
        runtime_dir.join("electron.exe")
    } else if cfg!(target_os = "macos") {
        runtime_dir.join("Electron.app/Contents/MacOS/Electron")
    } else {
        runtime_dir.join("electron")
    }
}

fn env_map() -> BTreeMap<String, String> {
    std::env::vars().collect()
}

fn latest_release_tag() -> Result<String, String> {
    let url = format!("https://api.github.com/repos/{REPO}/releases/latest");
    let response = ureq::get(&url)
        .set("User-Agent", "Penny-launcher")
        .set("Accept", "application/vnd.github+json")
        .timeout(Duration::from_secs(15))
        .call()
        .map_err(|error| error.to_string())?;
    let body: serde_json::Value = response.into_json().map_err(|error| error.to_string())?;
    if body.get("draft").and_then(|v| v.as_bool()).unwrap_or(false)
        || body.get("prerelease").and_then(|v| v.as_bool()).unwrap_or(false)
    {
        return Err("latest release is a draft or prerelease".into());
    }
    let tag = body
        .get("tag_name")
        .and_then(|value| value.as_str())
        .ok_or_else(|| "release has no tag_name".to_string())?;
    let version = tag.strip_prefix('v').unwrap_or(tag);
    if !crate::manifest::is_plain_version(version) {
        return Err("release tag is not a plain x.y.z version".into());
    }
    Ok(format!("v{version}"))
}

fn version_is_newer(candidate: &str, current: &str) -> bool {
    let parse = |value: &str| -> Vec<u64> {
        value
            .trim_start_matches('v')
            .split('.')
            .map(|part| part.parse().unwrap_or(0))
            .collect()
    };
    let a = parse(candidate);
    let b = parse(current);
    for index in 0..3 {
        let left = a.get(index).copied().unwrap_or(0);
        let right = b.get(index).copied().unwrap_or(0);
        if left != right {
            return left > right;
        }
    }
    false
}

fn set_status(state: &ControlState, update: impl FnOnce(&mut UpdateStatus)) {
    if let Ok(mut status) = state.status.lock() {
        update(&mut status);
    }
}

fn perform_update(
    root: &Path,
    tag: &str,
    control: &ControlState,
) -> Result<(), String> {
    set_status(control, |status| {
        status.phase = "checking".into();
        status.error = None;
        status.progress = Some(0.0);
    });
    let manifest = fetch_manifest(REPO, tag, RELEASE_PUBLIC_KEY_B64)?;
    let mut state = read_state(root);
    let platform = platform_key();
    let plan = plan_update(&manifest, &platform, &state.components)?;
    set_status(control, |status| {
        status.phase = "downloading".into();
        status.available = Some(manifest.version.clone());
        status.progress = Some(0.0);
    });
    let cache = cache_dir(root);
    let total = plan.downloads.len().max(1) as f64;
    for (index, component) in plan.downloads.iter().enumerate() {
        let downloaded = download_component(REPO, &manifest.tag, component, &cache)?;
        let expected_sha = &component.sha256;
        verify_component_file(&downloaded, expected_sha, component.size)?;
        set_status(control, |status| {
            status.progress = Some((index as f64 + 0.5) / total);
        });
    }
    let staging = staging_dir(root, &manifest.version);
    if staging.exists() {
        fs::remove_dir_all(&staging).map_err(|error| error.to_string())?;
    }
    for component in ["runtime", "desktop", "server", "postgres"] {
        let chosen = manifest
            .components
            .iter()
            .find(|entry| entry.id == component && entry.platform == platform)
            .ok_or_else(|| format!("missing component {component}"))?;
        let destination = staging.join(component);
        if let Some(downloaded) = plan
            .downloads
            .iter()
            .find(|entry| entry.file == chosen.file)
        {
            let archive = cache.join(&downloaded.file);
            verify_component_file(&archive, &downloaded.sha256, downloaded.size)?;
            extract_archive(&archive, &destination, &platform)?;
        } else {
            let current = state
                .current
                .clone()
                .ok_or_else(|| "no active version to reuse components from".to_string())?;
            let from = component_dir(root, &current, component);
            copy_dir(&from, &destination)?;
        }
        set_status(control, |status| {
            status.progress = Some(0.75 + 0.25 * index_progress(component));
        });
    }
    let previous = state.current.clone();
    let previous_schema_max = state.db_schema_max;
    let previous_components = state.components.clone();
    let mut next = commit_version(root, &staging, &manifest)?;
    next.pending = Some(PendingUpdate {
        version: manifest.version.clone(),
        previous,
        db_schema_max: manifest.db_schema.max,
        previous_db_schema_max: previous_schema_max,
        previous_components,
        attempts: 0,
    });
    write_state_atomic(root, &next)?;
    set_status(control, |status| {
        status.phase = "ready".into();
        status.version = Some(manifest.version.clone());
        status.available = Some(manifest.version.clone());
        status.progress = Some(1.0);
        status.restart_required = true;
    });
    Ok(())
}

fn index_progress(component: &str) -> f64 {
    match component {
        "runtime" => 0.25,
        "desktop" => 0.5,
        "server" => 0.75,
        _ => 1.0,
    }
}

fn copy_dir(from: &Path, to: &Path) -> Result<(), String> {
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
                    // Developer mode / privilege may be off; fall back to copying the target bytes.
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

fn launch_active(
    root: &Path,
    version: &str,
    control: &ControlState,
    port: u16,
    token: &str,
) -> Result<std::process::ExitStatus, String> {
    let runtime = component_dir(root, version, "runtime");
    let desktop = component_dir(root, version, "desktop");
    let server = component_dir(root, version, "server");
    let postgres = component_dir(root, version, "postgres");
    if !runtime.exists() || !desktop.exists() || !server.exists() || !postgres.exists() {
        return Err(format!("version {version} is incomplete"));
    }
    let envs = env_map();
    let data = data_dir(&platform_key(), &envs);
    fs::create_dir_all(&data).map_err(|error| error.to_string())?;
    let executable = runtime_executable(&runtime);
    Command::new(executable)
        .arg(&desktop)
        .env("PENNY_APP_ROOT", root)
        .env("PENNY_SERVER_DIR", &server)
        .env("PENNY_POSTGRES_DIR", &postgres)
        .env("PENNY_DATA_DIR", &data)
        .env("PENNY_DESKTOP_VERSION", version)
        .env("PENNY_LAUNCHER_CONTROL", format!("http://127.0.0.1:{port}"))
        .env("PENNY_LAUNCHER_TOKEN", token)
        .status()
        .map_err(|error| format!("failed to start Penny: {error}"))
}

pub fn run(install_root: Option<PathBuf>) {
    let executable = std::env::current_exe().unwrap_or_else(|_| PathBuf::from("."));
    let root = install_root
        .or_else(|| std::env::var("PENNY_INSTALL_DIR").ok().map(PathBuf::from))
        .unwrap_or_else(|| {
            executable
                .parent()
                .map(Path::to_path_buf)
                .unwrap_or_else(|| install_dir(&platform_key(), &env_map()))
        });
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
        gate: Arc::new(Mutex::new(GateState::default())),
        status: Arc::new(Mutex::new(UpdateStatus::default())),
        check_requested: Arc::new(Mutex::new(false)),
        restart_requested: Arc::new(Mutex::new(false)),
    };
    let (port, _server) = start_control_server(control.clone()).expect("control endpoint");
    let platform = platform_key();

    // Background update worker: the Core stays open while the launcher downloads and stages the
    // changed components; Electron only asks when the user is interactive and unlocked.
    {
        let worker_control = control.clone();
        let worker_root = root.clone();
        std::thread::spawn(move || loop {
            std::thread::sleep(Duration::from_millis(500));
            let check = worker_control
                .check_requested
                .lock()
                .map(|mut flag| std::mem::replace(&mut *flag, false))
                .unwrap_or(false);
            if !check {
                continue;
            }
            let gate = worker_control
                .gate
                .lock()
                .map(|gate| gate.clone())
                .unwrap_or_default();
            if !gate_allows_check(&gate) {
                set_status(&worker_control, |status| status.phase = "idle".into());
                continue;
            }
            let state = read_state(&worker_root);
            let Some(current) = state.current.clone() else {
                continue;
            };
            let Ok(tag) = latest_release_tag() else {
                continue;
            };
            if !version_is_newer(&tag, &current) {
                set_status(&worker_control, |status| {
                    status.phase = "idle".into();
                    status.available = None;
                    status.restart_required = false;
                });
                continue;
            }
            if let Err(error) = perform_update(&worker_root, &tag, &worker_control) {
                set_status(&worker_control, |status| {
                    status.phase = "error".into();
                    status.error = Some(error);
                });
            }
        });
    }

    loop {
        let mut state = read_state(&root);
        let version = state
            .pending
            .as_ref()
            .map(|pending| pending.version.clone())
            .or_else(|| state.current.clone());
        let Some(version) = version else {
            // Fresh install (or a lost state.json): bootstrap from the signed latest manifest.
            set_status(&control, |status| {
                status.phase = "checking".into();
                status.error = None;
            });
            let result = latest_release_tag()
                .and_then(|tag| perform_update(&root, &tag, &control).map(|_| tag));
            match result {
                Ok(_) => continue,
                Err(error) => {
                    set_status(&control, |status| {
                        status.phase = "error".into();
                        status.error = Some(error);
                    });
                    eprintln!("Penny could not download its first components from GitHub.");
                    std::process::exit(1);
                }
            }
        };
        let started = Instant::now();
        let outcome = launch_active(&root, &version, &control, port, &token);
        match outcome {
            Ok(status) if status.success() || state.pending.is_none() => {}
            _ => {}
        }
        // A version that exits quickly before Electron ever reported interactive/unlocked crashes.
        let ready = control
            .gate
            .lock()
            .map(|gate| {
                gate.interactive
                    && gate.unlocked
                    && gate.version.as_deref() == Some(version.as_str())
            })
            .unwrap_or(false);
        if ready {
            if let Ok(marked) = mark_ready(&root, &version) {
                state = marked;
            } else {
                state = read_state(&root);
            }
        } else {
            state = read_state(&root);
        }
        let restart = control
            .restart_requested
            .lock()
            .map(|mut flag| std::mem::replace(&mut *flag, false))
            .unwrap_or(false);
        if restart && state.pending.is_some() {
            let next = state.pending.as_ref().map(|pending| pending.version.clone());
            if let Some(next) = next {
                let mut updated = state.clone();
                updated.current = Some(next);
                updated.pending = None;
                let _ = write_state_atomic(&root, &updated);
                continue;
            }
        }
        if !ready && state.pending.is_some() && started.elapsed() < Duration::from_secs(20) {
            let mut updated = state.clone();
            if let Some(pending) = updated.pending.as_mut() {
                pending.attempts += 1;
            }
            let attempts = updated.pending.as_ref().map(|p| p.attempts).unwrap_or(0);
            let new_schema = updated.pending.as_ref().map(|p| p.db_schema_max).unwrap_or(0);
            let previous = updated.pending.as_ref().and_then(|p| p.previous.clone());
            let previous_schema_max = updated
                .pending
                .as_ref()
                .map(|p| p.previous_db_schema_max)
                .unwrap_or(0);
            let previous_components = updated
                .pending
                .as_ref()
                .map(|p| p.previous_components.clone())
                .unwrap_or_default();
            let decision = rollback_decision(
                false,
                previous.is_some(),
                attempts,
                new_schema,
                previous_schema_max,
            );
            match decision {
                RollbackDecision::Rollback => {
                    if let Some(prev) = previous {
                        updated.current = Some(prev);
                        updated.previous = None;
                        updated.pending = None;
                        updated.db_schema_max = previous_schema_max;
                        updated.components = previous_components;
                        let _ = write_state_atomic(&root, &updated);
                        continue;
                    }
                }
                RollbackDecision::RefuseRollbackForSchema => {
                    set_status(&control, |status| {
                        status.phase = "error".into();
                        status.error = Some("Rollback needs a database backup (schema changed)".into());
                    });
                    let _ = write_state_atomic(&root, &updated);
                    std::process::exit(1);
                }
                RollbackDecision::StayOnNew => {
                    let _ = write_state_atomic(&root, &updated);
                }
            }
        }

        // Wait for an update check request while the app is closed only when it was requested.
        let check = control
            .check_requested
            .lock()
            .map(|mut flag| std::mem::replace(&mut *flag, false))
            .unwrap_or(false);
        if check {
            let gate = control.gate.lock().map(|gate| gate.clone()).unwrap_or_default();
            if gate_allows_check(&gate) {
                if let (Some(current), Ok(tag)) = (state.current.clone(), latest_release_tag()) {
                    if version_is_newer(&tag, &current) {
                        if let Err(error) = perform_update(&root, &tag, &control) {
                            set_status(&control, |status| {
                                status.phase = "error".into();
                                status.error = Some(error);
                            });
                        } else {
                            continue;
                        }
                    }
                }
            } else {
                set_status(&control, |status| {
                    status.phase = "idle".into();
                });
            }
        }
        break;
    }
}
