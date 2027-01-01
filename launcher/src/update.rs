use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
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

pub const REQUIRED_COMPONENTS: [&str; 5] = ["runtime", "desktop", "server", "postgres", "launcher"];

/// Sentinel error returned when the caller's cooperative cancel flag was observed.
pub const CANCELLED: &str = "cancelled";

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
    for required in REQUIRED_COMPONENTS {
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

/// A stable URL on the latest release, used for the signed manifest so update checks never call
/// the GitHub API and never depend on a release snapshot.
pub fn stable_download_url(repo: &str, file: &str) -> Result<String, String> {
    if repo.split('/').count() != 2 || repo.contains("https://") {
        return Err(format!("invalid repo: {repo}"));
    }
    if !crate::manifest::is_safe_manifest_file(file) {
        return Err(format!("unsafe manifest file: {file}"));
    }
    Ok(format!(
        "https://github.com/{repo}/releases/latest/download/{file}"
    ))
}

fn agent() -> ureq::Agent {
    ureq::AgentBuilder::new()
        .redirects(0)
        .timeout_connect(Duration::from_secs(15))
        .timeout_read(Duration::from_secs(30))
        .build()
}

/// Only HTTPS GitHub and its object-storage hosts may serve release assets. Userinfo, plain HTTP,
/// non-default ports and any other host are refused before a request is made.
pub fn validate_download_url(raw: &str) -> Result<url::Url, String> {
    let url = url::Url::parse(raw).map_err(|_| format!("invalid download URL: {raw}"))?;
    if url.scheme() != "https" {
        return Err(format!("download URL must use HTTPS: {raw}"));
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err("download URL must not contain credentials".into());
    }
    if url.port().is_some() && url.port() != Some(443) {
        return Err("download URL must use the default HTTPS port".into());
    }
    let host = url
        .host_str()
        .ok_or_else(|| "download URL has no host".to_string())?
        .to_ascii_lowercase();
    let trusted = host == "github.com" || host.ends_with(".githubusercontent.com");
    if !trusted {
        return Err(format!("untrusted download host: {host}"));
    }
    Ok(url)
}

pub fn is_trusted_download_url(raw: &str) -> bool {
    validate_download_url(raw).is_ok()
}

fn resolve_redirect(base: &url::Url, location: &str) -> Result<url::Url, String> {
    let next = base
        .join(location)
        .map_err(|_| format!("invalid redirect target: {location}"))?;
    validate_download_url(next.as_str())
}

#[derive(Debug, Clone)]
struct DownloadError {
    message: String,
    retryable: bool,
    restart: bool,
    retry_after: Option<Duration>,
}

impl DownloadError {
    fn permanent(message: impl Into<String>) -> Self {
        Self {
            message: message.into(),
            retryable: false,
            restart: false,
            retry_after: None,
        }
    }
    fn retryable(message: impl Into<String>) -> Self {
        Self {
            message: message.into(),
            retryable: true,
            restart: false,
            retry_after: None,
        }
    }
}

fn parse_retry_after(value: Option<&str>) -> Option<Duration> {
    let raw = value?.trim();
    raw.parse::<u64>()
        .ok()
        .map(|seconds| Duration::from_secs(seconds.min(60)))
}

fn backoff_for(attempt: u32) -> Duration {
    let base = 500u64.saturating_mul(1u64 << attempt.min(4)).min(8_000);
    // Small bounded jitter avoids synchronized retries across many clients.
    let jitter = (std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|value| value.subsec_nanos() as u64)
        .unwrap_or(0))
        % 251;
    Duration::from_millis(base + jitter)
}

/// Downloads a component with resume (HTTP Range + If-Range), bounded retry with backoff and byte
/// progress. Idempotent components are reused when the installed SHA-256 matches.
pub fn download_component(
    repo: &str,
    tag: &str,
    component: &Component,
    cache: &Path,
    progress: Option<&dyn Fn(u64, u64)>,
    cancel: &dyn Fn() -> bool,
) -> Result<PathBuf, String> {
    if cancel() {
        return Err(CANCELLED.into());
    }
    fs::create_dir_all(cache).map_err(|error| error.to_string())?;
    let url = validate_download_url(&download_url(repo, tag, &component.file)?)?;
    let dest = cache.join(&component.file);
    if dest.exists() && verify_component_file(&dest, &component.sha256, component.size).is_ok() {
        if let Some(cb) = progress {
            cb(component.size, component.size);
        }
        return Ok(dest);
    }
    let partial = cache.join(format!("{}.part", component.file));
    let etag_file = cache.join(format!("{}.part.etag", component.file));
    let mut last_error = String::new();
    for attempt in 0..5u32 {
        if cancel() {
            return Err(CANCELLED.into());
        }
        if partial.exists()
            && fs::metadata(&partial).map(|m| m.len()).unwrap_or(0) == component.size
            && verify_component_file(&partial, &component.sha256, component.size).is_ok()
        {
            fs::rename(&partial, &dest).map_err(|error| error.to_string())?;
            let _ = fs::remove_file(&etag_file);
            return Ok(dest);
        }
        let mut wait = None;
        match download_once(
            &url,
            &dest,
            &partial,
            &etag_file,
            component.size,
            progress,
            cancel,
        ) {
            Ok(()) => {
                if cancel() {
                    let _ = fs::remove_file(&partial);
                    let _ = fs::remove_file(&etag_file);
                    return Err(CANCELLED.into());
                }
                if let Err(error) = verify_component_file(&partial, &component.sha256, component.size) {
                    last_error = error;
                    // A mismatch may be a stale partial or a changed remote file: start over.
                    let _ = fs::remove_file(&partial);
                    let _ = fs::remove_file(&etag_file);
                } else {
                    fs::rename(&partial, &dest).map_err(|error| error.to_string())?;
                    let _ = fs::remove_file(&etag_file);
                    return Ok(dest);
                }
            }
            Err(error) => {
                if error.restart {
                    let _ = fs::remove_file(&partial);
                    let _ = fs::remove_file(&etag_file);
                }
                if error.message == CANCELLED {
                    return Err(CANCELLED.into());
                }
                last_error = error.message;
                if !error.retryable {
                    return Err(format!(
                        "download failed for {}: {last_error}",
                        component.file
                    ));
                }
                wait = error.retry_after;
                // Keep a valid partial for the next attempt; drop an obviously broken one.
                if partial.exists()
                    && fs::metadata(&partial).map(|m| m.len()).unwrap_or(0) > component.size
                {
                    let _ = fs::remove_file(&partial);
                }
            }
        }
        if attempt < 4 {
            std::thread::sleep(wait.unwrap_or_else(|| backoff_for(attempt)));
        }
    }
    Err(format!("download failed for {}: {last_error}", component.file))
}

fn download_once(
    url: &url::Url,
    dest: &Path,
    partial: &Path,
    etag_file: &Path,
    expected_size: u64,
    progress: Option<&dyn Fn(u64, u64)>,
    cancel: &dyn Fn() -> bool,
) -> Result<(), DownloadError> {
    let existing = fs::metadata(partial).map(|m| m.len()).unwrap_or(0);
    let etag = fs::read_to_string(etag_file).ok().map(|s| s.trim().to_string());
    let resuming = existing > 0 && existing < expected_size && etag.is_some();
    let mut current = url.clone();
    for _hop in 0..=5 {
        let mut request = agent()
            .get(current.as_str())
            .set("User-Agent", "Penny-launcher");
        if resuming {
            request = request
                .set("Range", &format!("bytes={existing}-"))
                .set("If-Range", etag.as_deref().unwrap_or(""));
        }
        let response = match request.call() {
            Ok(response) => response,
            Err(ureq::Error::Status(status, response)) => {
                let retry_after = parse_retry_after(response.header("Retry-After"));
                return match status {
                    416 => Err(DownloadError {
                        message: "HTTP 416".into(),
                        retryable: true,
                        restart: true,
                        retry_after: None,
                    }),
                    408 | 429 | 503 => {
                        let mut error = DownloadError::retryable(format!("HTTP {status}"));
                        error.retry_after = retry_after;
                        Err(error)
                    }
                    400..=499 => Err(DownloadError::permanent(format!("HTTP {status}"))),
                    _ => Err(DownloadError::retryable(format!("HTTP {status}"))),
                };
            }
            Err(error) => {
                return Err(DownloadError::retryable(format!(
                    "network error: {error}"
                )))
            }
        };
        let status = response.status();
        if matches!(status, 301 | 302 | 303 | 307 | 308) {
            let location = response
                .header("Location")
                .ok_or_else(|| DownloadError::permanent("redirect without a target"))?;
            current = resolve_redirect(&current, location)
                .map_err(|message| DownloadError::permanent(message))?;
            continue;
        }
        if status == 416 {
            return Err(DownloadError {
                message: "HTTP 416".into(),
                retryable: true,
                restart: true,
                retry_after: None,
            });
        }
        if status == 429 || status == 503 {
            let mut error = DownloadError::retryable(format!("HTTP {status}"));
            error.retry_after = parse_retry_after(response.header("Retry-After"));
            return Err(error);
        }
        if (400..500).contains(&status) {
            return Err(DownloadError::permanent(format!("HTTP {status}")));
        }
        if status >= 500 {
            return Err(DownloadError::retryable(format!("HTTP {status}")));
        }
        let append = resuming && status == 206;
        if !append && status != 200 {
            return Err(DownloadError::permanent(format!("HTTP {status}")));
        }
        if let Some(tag) = response.header("ETag") {
            let _ = fs::write(etag_file, tag);
        }
        if !append {
            let _ = fs::remove_file(partial);
        }
        let mut written = if append { existing } else { 0 };
        let mut reader = response.into_reader();
        let mut file = fs::OpenOptions::new()
            .create(true)
            .write(true)
            .append(append)
            .truncate(!append)
            .open(partial)
            .map_err(|error| DownloadError::retryable(format!("cannot write download: {error}")))?;
        let mut buffer = [0u8; 64 * 1024];
        loop {
            if cancel() {
                drop(file);
                return Err(DownloadError::permanent(CANCELLED));
            }
            let read = reader
                .read(&mut buffer)
                .map_err(|error| DownloadError::retryable(format!("read failed: {error}")))?;
            if read == 0 {
                break;
            }
            file.write_all(&buffer[..read])
                .map_err(|error| DownloadError::retryable(format!("write failed: {error}")))?;
            written += read as u64;
            if let Some(cb) = progress {
                cb(written.min(expected_size), expected_size);
            }
        }
        file.flush()
            .map_err(|error| DownloadError::retryable(format!("flush failed: {error}")))?;
        file.sync_all()
            .map_err(|error| DownloadError::retryable(format!("sync failed: {error}")))?;
        if written != expected_size {
            return Err(DownloadError::retryable(format!(
                "incomplete download: {written}/{expected_size} bytes"
            )));
        }
        let _ = dest;
        return Ok(());
    }
    Err(DownloadError::permanent("too many redirects"))
}

/// Downloads the signed `update-manifest.json` of the latest release and its detached signature.
/// The signature is verified before any field is trusted. No GitHub API call is involved.
pub fn fetch_latest_manifest(repo: &str, public_key_b64: &str) -> Result<Manifest, String> {
    fetch_latest_manifest_with_cancel(repo, public_key_b64, &|| false)
}

/// Same as fetch_latest_manifest, with a cooperative cancel check so the installer window can
/// stop waiting for a slow or unreachable release server.
pub fn fetch_latest_manifest_with_cancel(
    repo: &str,
    public_key_b64: &str,
    cancel: &dyn Fn() -> bool,
) -> Result<Manifest, String> {
    if cancel() {
        return Err(CANCELLED.into());
    }
    let manifest_url = stable_download_url(repo, "update-manifest.json")?;
    let signature_url = stable_download_url(repo, "update-manifest.json.sig")?;
    let manifest_bytes = http_get_bytes_retry(&manifest_url, 512 * 1024, cancel)?;
    if cancel() {
        return Err(CANCELLED.into());
    }
    let signature = http_get_string_retry(&signature_url, 8 * 1024, cancel)?;
    if cancel() {
        return Err(CANCELLED.into());
    }
    crate::manifest::verify_manifest_bytes(&manifest_bytes, signature.trim(), public_key_b64)
}

fn http_get_bytes_retry(
    url: &str,
    limit: usize,
    cancel: &dyn Fn() -> bool,
) -> Result<Vec<u8>, String> {
    let mut last_error = String::new();
    for attempt in 0..3u32 {
        if cancel() {
            return Err(CANCELLED.into());
        }
        match http_get_bytes(url, limit) {
            Ok(bytes) => return Ok(bytes),
            Err(error) => {
                if cancel() {
                    return Err(CANCELLED.into());
                }
                let permanent = (error.starts_with("HTTP 4")
                    && !error.starts_with("HTTP 408")
                    && !error.starts_with("HTTP 429"))
                    || error.starts_with("response is too large");
                last_error = error;
                if permanent {
                    break;
                }
                if attempt < 2 {
                    std::thread::sleep(backoff_for(attempt));
                }
            }
        }
    }
    Err(last_error)
}

fn http_get_string_retry(
    url: &str,
    limit: usize,
    cancel: &dyn Fn() -> bool,
) -> Result<String, String> {
    let mut last_error = String::new();
    for attempt in 0..3u32 {
        if cancel() {
            return Err(CANCELLED.into());
        }
        match http_get_string(url, limit) {
            Ok(text) => return Ok(text),
            Err(error) => {
                if cancel() {
                    return Err(CANCELLED.into());
                }
                let permanent = (error.starts_with("HTTP 4")
                    && !error.starts_with("HTTP 408")
                    && !error.starts_with("HTTP 429"))
                    || error.starts_with("response is too large");
                last_error = error;
                if permanent {
                    break;
                }
                if attempt < 2 {
                    std::thread::sleep(backoff_for(attempt));
                }
            }
        }
    }
    Err(last_error)
}

/// Downloads the signed manifest of a specific release tag (used by the installer when the latest
/// tag is already known or for verification tests).
pub fn fetch_manifest(repo: &str, tag: &str, public_key_b64: &str) -> Result<Manifest, String> {
    let manifest_url = download_url(repo, tag, "update-manifest.json")
        .map_err(|_| "update manifest file name is invalid".to_string())?;
    let signature_url = download_url(repo, tag, "update-manifest.json.sig")
        .map_err(|_| "update manifest signature file name is invalid".to_string())?;
    let no_cancel = || false;
    let manifest_bytes = http_get_bytes_retry(&manifest_url, 512 * 1024, &no_cancel)?;
    let signature = http_get_string_retry(&signature_url, 8 * 1024, &no_cancel)?;
    crate::manifest::verify_manifest_bytes(&manifest_bytes, signature.trim(), public_key_b64)
}

fn http_get_bytes(url: &str, limit: usize) -> Result<Vec<u8>, String> {
    let mut current = validate_download_url(url)?;
    for _hop in 0..=5 {
        let response = agent()
            .get(current.as_str())
            .set("User-Agent", "Penny-launcher")
            .call();
        let response = match response {
            Ok(response) => response,
            Err(ureq::Error::Status(status, _)) => return Err(format!("HTTP {status}")),
            Err(error) => return Err(error.to_string()),
        };
        let status = response.status();
        if matches!(status, 301 | 302 | 303 | 307 | 308) {
            let location = response
                .header("Location")
                .ok_or_else(|| "redirect without a target".to_string())?;
            current = resolve_redirect(&current, location)?;
            continue;
        }
        if status != 200 {
            return Err(format!("HTTP {status}"));
        }
        let mut reader = response.into_reader();
        let mut buffer = Vec::new();
        let mut chunk = [0u8; 8192];
        loop {
            let read = reader.read(&mut chunk).map_err(|error| error.to_string())?;
            if read == 0 {
                break;
            }
            buffer.extend_from_slice(&chunk[..read]);
            if buffer.len() > limit {
                return Err("response is too large".into());
            }
        }
        return Ok(buffer);
    }
    Err("too many redirects".into())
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
                component("launcher", "win32-x64", 'f'),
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
        assert_eq!(downloads, vec!["server", "postgres", "launcher"]);
    }

    #[test]
    fn refuses_a_manifest_missing_a_required_component() {
        let mut manifest = manifest();
        manifest.components.retain(|component| component.id != "postgres");
        assert!(plan_update(&manifest, "win32-x64", &[]).is_err());
    }

    #[test]
    fn first_install_downloads_all_five_components() {
        let plan = plan_update(&manifest(), "win32-x64", &[]).unwrap();
        assert_eq!(plan.downloads.len(), 5);
        assert!(plan.reused.is_empty());
        let linux = plan_update(&manifest(), "linux-x64", &[]);
        assert!(linux.is_err());
        assert!(plan_update(&manifest(), "darwin-arm64", &[]).is_err());
    }

    #[test]
    fn builds_stable_manifest_urls_and_refuses_unsafe_names() {
        assert_eq!(
            stable_download_url("Sergey-Bar/Penny", "update-manifest.json").unwrap(),
            "https://github.com/Sergey-Bar/Penny/releases/latest/download/update-manifest.json"
        );
        assert!(stable_download_url("evil", "update-manifest.json").is_err());
        assert!(stable_download_url("Sergey-Bar/Penny", "../x").is_err());
    }

    #[test]
    fn only_trusts_https_github_and_object_hosts() {
        assert!(is_trusted_download_url(
            "https://github.com/Sergey-Bar/Penny/releases/download/v4.1.0/x.tar.zst"
        ));
        assert!(is_trusted_download_url(
            "https://objects.githubusercontent.com/github-production-release-asset/x"
        ));
        assert!(is_trusted_download_url(
            "https://release-assets.githubusercontent.com/x"
        ));
        assert!(!is_trusted_download_url("http://github.com/x"));
        assert!(!is_trusted_download_url("https://evil.example/x"));
        assert!(!is_trusted_download_url("https://evilgithub.com/x"));
        assert!(!is_trusted_download_url("https://user:pass@github.com/x"));
        assert!(!is_trusted_download_url("https://github.com:8443/x"));
        assert!(!is_trusted_download_url("not a url"));
    }

    #[test]
    fn redirects_stay_on_trusted_hosts() {
        let base = validate_download_url(
            "https://github.com/Sergey-Bar/Penny/releases/download/v4.1.0/x.tar.zst",
        )
        .unwrap();
        assert_eq!(
            resolve_redirect(&base, "https://objects.githubusercontent.com/a/b")
                .unwrap()
                .host_str(),
            Some("objects.githubusercontent.com")
        );
        assert!(resolve_redirect(&base, "https://evil.example/a").is_err());
        assert!(resolve_redirect(&base, "http://github.com/a").is_err());
    }
}
