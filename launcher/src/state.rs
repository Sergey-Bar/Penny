use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use crate::manifest::Manifest;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct InstalledComponent {
    pub id: String,
    pub platform: String,
    pub version: String,
    pub sha256: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
pub struct PendingUpdate {
    pub version: String,
    pub previous: Option<String>,
    pub db_schema_max: u32,
    #[serde(default)]
    pub previous_db_schema_max: u32,
    #[serde(default)]
    pub previous_components: Vec<InstalledComponent>,
    /// The component set of the pending version, swapped in only after the new version is ready.
    #[serde(default)]
    pub components: Vec<InstalledComponent>,
    #[serde(default)]
    pub attempts: u32,
    #[serde(default)]
    pub migration_started: bool,
}

/// Persistent launcher state. `state.json` is replaced atomically (write temp + rename).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
pub struct State {
    pub version: Option<String>,
    pub current: Option<String>,
    pub previous: Option<String>,
    #[serde(default)]
    pub components: Vec<InstalledComponent>,
    #[serde(default)]
    pub db_schema_max: u32,
    #[serde(default)]
    pub pending: Option<PendingUpdate>,
    #[serde(default)]
    pub last_ready: Option<String>,
}

pub fn state_path(root: &Path) -> PathBuf {
    root.join("state.json")
}

pub fn version_dir(root: &Path, version: &str) -> PathBuf {
    root.join("versions").join(version)
}

pub fn read_state(root: &Path) -> State {
    fs::read(state_path(root))
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

#[cfg(windows)]
pub fn replace_file(temp: &Path, target: &Path) -> std::io::Result<()> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Storage::FileSystem::{
        MoveFileExW, MOVEFILE_REPLACE_EXISTING, MOVEFILE_WRITE_THROUGH,
    };
    let wide = |path: &Path| -> Vec<u16> {
        path.as_os_str()
            .encode_wide()
            .chain(std::iter::once(0))
            .collect()
    };
    let source = wide(temp);
    let destination = wide(target);
    let ok = unsafe {
        MoveFileExW(
            source.as_ptr(),
            destination.as_ptr(),
            MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH,
        )
    };
    if ok == 0 {
        Err(std::io::Error::last_os_error())
    } else {
        Ok(())
    }
}

#[cfg(not(windows))]
pub fn replace_file(temp: &Path, target: &Path) -> std::io::Result<()> {
    fs::rename(temp, target)
}

pub fn write_state_atomic(root: &Path, state: &State) -> Result<(), String> {
    fs::create_dir_all(root).map_err(|error| error.to_string())?;
    let target = state_path(root);
    let temp = root.join(format!("state.json.tmp-{}", std::process::id()));
    let bytes = serde_json::to_vec_pretty(state).map_err(|error| error.to_string())?;
    fs::write(&temp, bytes).map_err(|error| error.to_string())?;
    replace_file(&temp, &target).map_err(|error| {
        let _ = fs::remove_file(&temp);
        error.to_string()
    })
}

/// Components recorded for the active version.
pub fn components_by_key(state: &State) -> BTreeMap<String, &InstalledComponent> {
    state
        .components
        .iter()
        .map(|component| (format!("{}:{}", component.id, component.platform), component))
        .collect()
}

/// Decides whether an automatic rollback is allowed after a failed start.
/// A rollback is refused when the new set already applied a database schema the previous set does
/// not support; recovery must use the backup instead of silently downgrading.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RollbackDecision {
    Rollback,
    StayOnNew,
    RefuseRollbackForSchema,
}

pub fn rollback_decision(
    new_version_ready: bool,
    previous_exists: bool,
    attempts: u32,
    new_db_schema: u32,
    previous_db_schema: u32,
    migration_started: bool,
) -> RollbackDecision {
    if new_version_ready || !previous_exists || attempts == 0 {
        return RollbackDecision::StayOnNew;
    }
    // A failure before migrations started is always safe to roll back. Once migrations may have
    // applied a newer schema (`migrationStarted` and `new_db_schema > previous_db_schema`), never
    // roll back automatically; recovery uses the verified pre-migration backup.
    if migration_started && new_db_schema > previous_db_schema {
        return RollbackDecision::RefuseRollbackForSchema;
    }
    RollbackDecision::Rollback
}

/// Removes version directories other than the active and previous sets.
pub fn prune_old_versions(root: &Path, keep: &[&str]) -> Result<Vec<String>, String> {
    let versions = root.join("versions");
    let mut removed = Vec::new();
    let entries = match fs::read_dir(&versions) {
        Ok(entries) => entries,
        Err(_) => return Ok(removed),
    };
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if keep.contains(&name.as_str()) || name.starts_with('.') {
            continue;
        }
        let path = entry.path();
        if path.is_dir() {
            fs::remove_dir_all(&path).map_err(|error| error.to_string())?;
            removed.push(name);
        }
    }
    Ok(removed)
}

/// Records a ready signal from Electron/launcher shell. Only a ready signal from the pending set
/// promotes `current`; a ready signal from the old set while an update is pending never clears it
/// and never flips the active version. `migrationStarted` and readiness come from the shell's
/// startup phase, not from the lock screen.
pub fn mark_ready(root: &Path, version: &str) -> Result<State, String> {
    let mut state = read_state(root);
    if state.pending.as_ref().map(|p| p.version.as_str()) == Some(version) {
        let pending = state.pending.take().unwrap();
        state.current = Some(version.to_string());
        state.previous = pending.previous.filter(|previous| previous != version);
        state.db_schema_max = pending.db_schema_max;
        state.components = pending.components;
        state.version = Some(version.to_string());
        state.last_ready = Some(version.to_string());
        write_state_atomic(root, &state)?;
        let keep: Vec<&str> = [state.current.as_deref(), state.previous.as_deref()]
            .into_iter()
            .flatten()
            .collect();
        let _ = prune_old_versions(root, &keep);
        return Ok(state);
    }
    if state.pending.is_none() && state.current.as_deref() == Some(version) {
        state.version = Some(version.to_string());
        state.last_ready = Some(version.to_string());
        write_state_atomic(root, &state)?;
        return Ok(state);
    }
    state.last_ready = Some(version.to_string());
    write_state_atomic(root, &state)?;
    Ok(state)
}

/// Stages a downloaded version without changing the active version. The version directory is
/// moved into place and `state.json` records `pending` in one atomic write, so a crash can never
/// promote a set that was never reported ready.
pub fn stage_version(root: &Path, staged_dir: &Path, manifest: &Manifest) -> Result<State, String> {
    let mut state = read_state(root);
    let version = manifest.version.clone();
    let final_dir = version_dir(root, &version);
    if staged_dir != final_dir {
        let mut backup: Option<PathBuf> = None;
        if final_dir.exists() {
            // Same-version repair must never delete the active version before the replacement is
            // safely in place: move it aside first, then swap and only then drop the backup.
            let versions_dir = root.join("versions");
            fs::create_dir_all(&versions_dir).map_err(|error| error.to_string())?;
            let aside = versions_dir.join(format!(
                ".{version}.old-{}",
                std::process::id()
            ));
            let _ = fs::remove_dir_all(&aside);
            fs::rename(&final_dir, &aside).map_err(|error| error.to_string())?;
            backup = Some(aside);
        }
        if let Some(parent) = final_dir.parent() {
            fs::create_dir_all(parent).map_err(|error| error.to_string())?;
        }
        if let Err(error) = fs::rename(staged_dir, &final_dir) {
            if let Some(aside) = backup {
                let _ = fs::rename(&aside, &final_dir);
            }
            return Err(error.to_string());
        }
        if let Some(aside) = backup {
            let _ = fs::remove_dir_all(aside);
        }
    }
    let previous = state.current.clone().filter(|current| current != &version);
    let previous_schema_max = state.db_schema_max;
    let previous_components = state.components.clone();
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
    state.pending = Some(PendingUpdate {
        version: version.clone(),
        previous,
        db_schema_max: manifest.db_schema.max,
        previous_db_schema_max: previous_schema_max,
        previous_components,
        components,
        attempts: 0,
        migration_started: false,
    });
    write_state_atomic(root, &state)?;
    Ok(state)
}

/// Backwards-compatible name for [`stage_version`]; it never changes `current`.
pub fn commit_version(root: &Path, staged_dir: &Path, manifest: &Manifest) -> Result<State, String> {
    stage_version(root, staged_dir, manifest)
}

/// Drops a pending update without touching the active version or `data`.
pub fn abort_pending(root: &Path, version: &str) -> Result<State, String> {
    let mut state = read_state(root);
    if state.pending.as_ref().map(|p| p.version.as_str()) == Some(version) {
        state.pending = None;
        write_state_atomic(root, &state)?;
    }
    let removed = version_dir(root, version);
    if removed.exists() && state.current.as_deref() != Some(version) {
        let _ = fs::remove_dir_all(removed);
    }
    Ok(state)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::manifest::{Component, DbSchema};

    fn manifest(version: &str, db_max: u32) -> Manifest {
        Manifest {
            schema: 1,
            version: version.into(),
            tag: format!("v{version}"),
            published_at: "2026-12-22T10:00:00Z".into(),
            min_launcher: "1.0.0".into(),
            components: vec![Component {
                id: "server".into(),
                platform: "win32-x64".into(),
                version: version.into(),
                file: format!("Penny-{version}-server-win32-x64.tar.zst"),
                sha256: "a".repeat(64),
                size: 1,
            }],
            db_schema: DbSchema { max: db_max },
        }
    }

    #[test]
    fn rollback_rules_respect_the_database_schema() {
        assert_eq!(
            rollback_decision(false, true, 1, 2, 2, false),
            RollbackDecision::Rollback
        );
        // Failure before migrationStarted is safe even when the candidate declares a newer schema.
        assert_eq!(
            rollback_decision(false, true, 1, 3, 2, false),
            RollbackDecision::Rollback
        );
        // After migrations started with a new schema, no automatic rollback.
        assert_eq!(
            rollback_decision(false, true, 1, 3, 2, true),
            RollbackDecision::RefuseRollbackForSchema
        );
        assert_eq!(
            rollback_decision(true, true, 1, 2, 2, false),
            RollbackDecision::StayOnNew
        );
        assert_eq!(
            rollback_decision(false, false, 1, 2, 2, false),
            RollbackDecision::StayOnNew
        );
        assert_eq!(
            rollback_decision(false, true, 0, 2, 2, false),
            RollbackDecision::StayOnNew
        );
    }

    #[test]
    fn stages_without_promoting_and_promotes_only_after_ready() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let staged = root.join("staging/4.1.0");
        fs::create_dir_all(staged.join("server")).unwrap();
        fs::write(staged.join("server/server.js"), "v2").unwrap();
        let state = stage_version(root, &staged, &manifest("4.1.0", 1)).unwrap();
        assert_eq!(state.current, None);
        assert_eq!(state.pending.as_ref().map(|p| p.version.as_str()), Some("4.1.0"));
        assert!(root.join("versions/4.1.0/server/server.js").exists());

        let state = mark_ready(root, "4.1.0").unwrap();
        assert_eq!(state.current.as_deref(), Some("4.1.0"));
        assert_eq!(state.previous, None);
        assert!(state.pending.is_none());
        assert_eq!(state.db_schema_max, 1);

        let staged2 = root.join("staging/4.2.0");
        fs::create_dir_all(staged2.join("server")).unwrap();
        fs::write(staged2.join("server/server.js"), "v3").unwrap();
        let state = stage_version(root, &staged2, &manifest("4.2.0", 2)).unwrap();
        // The active version stays the old one until the new version reports ready.
        assert_eq!(state.current.as_deref(), Some("4.1.0"));
        assert_eq!(state.pending.as_ref().map(|p| p.version.as_str()), Some("4.2.0"));
        assert_eq!(state.db_schema_max, 1);

        let state = mark_ready(root, "4.2.0").unwrap();
        assert_eq!(state.current.as_deref(), Some("4.2.0"));
        assert_eq!(state.previous.as_deref(), Some("4.1.0"));
        assert_eq!(state.db_schema_max, 2);
        assert_eq!(state.last_ready.as_deref(), Some("4.2.0"));
        assert!(state.pending.is_none());
        assert_eq!(read_state(root).current.as_deref(), Some("4.2.0"));
    }

    #[test]
    fn a_ready_signal_from_the_old_version_never_clears_pending() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        for version in ["4.1.0", "4.2.0"] {
            let staged = root.join("staging").join(version);
            fs::create_dir_all(staged.join("server")).unwrap();
            let state = stage_version(root, &staged, &manifest(version, 1)).unwrap();
            if version == "4.1.0" {
                mark_ready(root, version).unwrap();
                let _ = state;
            }
        }
        let state = mark_ready(root, "4.1.0").unwrap();
        assert_eq!(state.current.as_deref(), Some("4.1.0"));
        assert_eq!(state.pending.as_ref().map(|p| p.version.as_str()), Some("4.2.0"));
    }

    #[test]
    fn abort_pending_keeps_the_active_version_and_its_data() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let staged = root.join("staging/4.1.0");
        fs::create_dir_all(staged.join("server")).unwrap();
        stage_version(root, &staged, &manifest("4.1.0", 1)).unwrap();
        mark_ready(root, "4.1.0").unwrap();
        let staged2 = root.join("staging/4.2.0");
        fs::create_dir_all(staged2.join("server")).unwrap();
        stage_version(root, &staged2, &manifest("4.2.0", 2)).unwrap();
        let state = abort_pending(root, "4.2.0").unwrap();
        assert_eq!(state.current.as_deref(), Some("4.1.0"));
        assert!(state.pending.is_none());
        assert!(!root.join("versions/4.2.0").exists());
        assert!(root.join("versions/4.1.0").exists());
    }

    #[test]
    fn prunes_versions_that_are_not_current_or_previous() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        for version in ["4.0.0", "4.1.0", "4.2.0"] {
            fs::create_dir_all(root.join("versions").join(version)).unwrap();
        }
        let removed = prune_old_versions(root, &["4.2.0", "4.1.0"]).unwrap();
        assert_eq!(removed, vec!["4.0.0"]);
        assert!(root.join("versions/4.1.0").exists());
        assert!(root.join("versions/4.2.0").exists());
    }
}
