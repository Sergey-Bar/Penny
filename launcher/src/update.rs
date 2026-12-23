use std::fs;
use std::path::Path;
use std::time::Duration;

use crate::manifest::{download_url, verify_component_file, Component, Manifest};
use crate::state::InstalledComponent;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UpdatePlan {
    /// Components that must be downloaded and verified.
    pub downloads: Vec<Component>,
    /// Components already installed with the same SHA-256 and reusable without a download.
    pub reused: Vec<Component>,
}

/// Chooses only the components for this platform/arch that differ from the installed set.
pub fn plan_update(
    manifest: &Manifest,
    platform_key: &str,
    installed: &[InstalledComponent],
) -> Result<UpdatePlan, String> {
    let available: Vec<&Component> = manifest
        .components
        .iter()
        .filter(|component| component.platform == platform_key)
        .collect();
    for required in ["runtime", "desktop", "server", "postgres"] {
        if !available.iter().any(|component| component.id == required) {
            return Err(format!(
                "manifest has no {required} component for {platform_key}"
            ));
        }
    }
    let mut downloads = Vec::new();
    let mut reused = Vec::new();
    for component in available {
        let existing = installed
            .iter()
            .find(|entry| entry.id == component.id && entry.platform == component.platform);
        let same = existing
            .map(|entry| entry.sha256.eq_ignore_ascii_case(&component.sha256))
            .unwrap_or(false);
        if same {
            reused.push(component.clone());
        } else {
            downloads.push(component.clone());
        }
    }
    Ok(UpdatePlan { downloads, reused })
}

/// Downloads a component with a bounded retry loop, writing to `<dest>.part` first.
pub fn download_component(
    repo: &str,
    tag: &str,
    component: &Component,
    cache: &Path,
) -> Result<std::path::PathBuf, String> {
    fs::create_dir_all(cache).map_err(|error| error.to_string())?;
    let url = download_url(repo, tag, &component.file)?;
    let dest = cache.join(&component.file);
    let partial = cache.join(format!("{}.part", component.file));
    let mut last_error = String::new();
    for attempt in 0..3u32 {
        let _ = fs::remove_file(&partial);
        match download_once(&url, &partial) {
            Ok(()) => {
                if let Err(error) = verify_component_file(&partial, &component.sha256, component.size) {
                    last_error = error;
                } else {
                    fs::rename(&partial, &dest).map_err(|error| error.to_string())?;
                    return Ok(dest);
                }
            }
            Err(error) => last_error = error,
        }
        if attempt < 2 {
            std::thread::sleep(Duration::from_millis(500 * (u64::from(attempt) + 1)));
        }
    }
    let _ = fs::remove_file(&partial);
    Err(format!("download failed for {}: {last_error}", component.file))
}

fn download_once(url: &str, dest: &Path) -> Result<(), String> {
    let response = ureq::get(url)
        .set("User-Agent", "Penny-launcher")
        .timeout(Duration::from_secs(30))
        .call()
        .map_err(|error| error.to_string())?;
    if response.status() != 200 {
        return Err(format!("HTTP {}", response.status()));
    }
    let mut reader = response.into_reader();
    let mut file = fs::File::create(dest).map_err(|error| error.to_string())?;
    std::io::copy(&mut reader, &mut file).map_err(|error| error.to_string())?;
    file.sync_all().map_err(|error| error.to_string())?;
    Ok(())
}

/// Downloads `update-manifest.json` and its detached signature. Verification happens before parsing.
pub fn fetch_manifest(
    repo: &str,
    tag: &str,
    public_key_b64: &str,
) -> Result<Manifest, String> {
    let manifest_url = download_url(repo, tag, "update-manifest.json")
        .map_err(|_| "update manifest file name is invalid".to_string())?;
    let signature_url = download_url(repo, tag, "update-manifest.json.sig")
        .map_err(|_| "update manifest signature file name is invalid".to_string())?;
    let manifest_bytes = http_get_bytes(&manifest_url, 512 * 1024)?;
    let signature = http_get_string(&signature_url, 8 * 1024)?;
    crate::manifest::verify_manifest_bytes(&manifest_bytes, signature.trim(), public_key_b64)
}

fn http_get_bytes(url: &str, limit: usize) -> Result<Vec<u8>, String> {
    let response = ureq::get(url)
        .set("User-Agent", "Penny-launcher")
        .timeout(Duration::from_secs(20))
        .call()
        .map_err(|error| error.to_string())?;
    if response.status() != 200 {
        return Err(format!("HTTP {}", response.status()));
    }
    let mut reader = response.into_reader();
    let mut buffer = Vec::new();
    let mut chunk = [0u8; 8192];
    loop {
        let read = std::io::Read::read(&mut reader, &mut chunk).map_err(|error| error.to_string())?;
        if read == 0 {
            break;
        }
        buffer.extend_from_slice(&chunk[..read]);
        if buffer.len() > limit {
            return Err("response is too large".into());
        }
    }
    Ok(buffer)
}

fn http_get_string(url: &str, limit: usize) -> Result<String, String> {
    let bytes = http_get_bytes(url, limit)?;
    String::from_utf8(bytes).map_err(|_| "signature response is not UTF-8".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::manifest::DbSchema;

    fn component(id: &str, platform: &str, sha: char) -> Component {
        Component {
            id: id.into(),
            platform: platform.into(),
            version: "4.1.0".into(),
            file: format!("Penny-4.1.0-{id}-{platform}.tar.zst"),
            sha256: sha.to_string().repeat(64),
            size: 10,
        }
    }

    fn manifest() -> Manifest {
        Manifest {
            schema: 1,
            version: "4.1.0".into(),
            tag: "v4.1.0".into(),
            published_at: "2026-12-22T10:00:00Z".into(),
            min_launcher: "1.0.0".into(),
            components: vec![
                component("runtime", "win32-x64", 'a'),
                component("desktop", "win32-x64", 'b'),
                component("server", "win32-x64", 'c'),
                component("postgres", "win32-x64", 'd'),
                component("server", "linux-x64", 'e'),
            ],
            db_schema: DbSchema { max: 0 },
        }
    }

    #[test]
    fn reuses_only_components_with_the_same_sha256() {
        let manifest = manifest();
        let installed = vec![
            InstalledComponent {
                id: "runtime".into(),
                platform: "win32-x64".into(),
                version: "4.0.0".into(),
                sha256: "a".repeat(64),
            },
            InstalledComponent {
                id: "desktop".into(),
                platform: "win32-x64".into(),
                version: "4.0.0".into(),
                sha256: "b".repeat(64),
            },
            InstalledComponent {
                id: "server".into(),
                platform: "win32-x64".into(),
                version: "4.0.0".into(),
                sha256: "0".repeat(64),
            },
        ];
        let plan = plan_update(&manifest, "win32-x64", &installed).unwrap();
        let reused: Vec<&str> = plan.reused.iter().map(|c| c.id.as_str()).collect();
        let downloads: Vec<&str> = plan.downloads.iter().map(|c| c.id.as_str()).collect();
        assert_eq!(reused, vec!["runtime", "desktop"]);
        assert_eq!(downloads, vec!["server", "postgres"]);
    }

    #[test]
    fn refuses_a_manifest_missing_a_required_component() {
        let mut manifest = manifest();
        manifest.components.retain(|component| component.id != "postgres");
        assert!(plan_update(&manifest, "win32-x64", &[]).is_err());
    }

    #[test]
    fn first_install_downloads_all_four_components() {
        let plan = plan_update(&manifest(), "win32-x64", &[]).unwrap();
        assert_eq!(plan.downloads.len(), 4);
        assert!(plan.reused.is_empty());
        let linux = plan_update(&manifest(), "linux-x64", &[]);
        assert!(linux.is_err());
    }
}
