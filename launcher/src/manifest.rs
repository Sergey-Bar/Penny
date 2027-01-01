use base64::Engine;
use ed25519_dalek::{Signature, Verifier, VerifyingKey};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashSet;
use std::fs;
use std::path::Path;

pub const MANIFEST_SCHEMA: u32 = 1;
pub const COMPONENT_IDS: [&str; 5] = ["runtime", "desktop", "server", "postgres", "launcher"];
pub const PLATFORM_ARCHES: [&str; 2] = ["win32-x64", "linux-x64"];

/// Public release key (SPKI DER, base64). Same Ed25519 key as SHA256SUMS.txt.
pub const RELEASE_PUBLIC_KEY_B64: &str =
    "MCowBQYDK2VwAyEAxlqDh/xduGeEfPRwYB/L+jp/Kn8Y+yFz5FK6XoBcesU=";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Manifest {
    pub schema: u32,
    pub version: String,
    pub tag: String,
    #[serde(rename = "publishedAt")]
    pub published_at: String,
    #[serde(rename = "minLauncher")]
    pub min_launcher: String,
    pub components: Vec<Component>,
    #[serde(rename = "dbSchema")]
    pub db_schema: DbSchema,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Component {
    pub id: String,
    pub platform: String,
    pub version: String,
    pub file: String,
    pub sha256: String,
    pub size: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct DbSchema {
    pub max: u32,
}

pub fn is_plain_version(value: &str) -> bool {
    let parts: Vec<&str> = value.split('.').collect();
    parts.len() == 3
        && parts
            .iter()
            .all(|part| !part.is_empty() && part.chars().all(|c| c.is_ascii_digit()))
}

pub fn archive_extension(platform: &str) -> Result<&'static str, String> {
    if !PLATFORM_ARCHES.contains(&platform) {
        return Err(format!("unsupported platform: {platform}"));
    }
    match platform.split('-').next().unwrap_or("") {
        "win32" | "linux" => Ok("tar.zst"),
        _ => Err(format!("unsupported platform: {platform}")),
    }
}

/// Compares two plain x.y.z versions.
pub fn version_is_newer(candidate: &str, current: &str) -> bool {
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

/// A component file is a bare archive name: no URL, slash, parent segment, drive or colon.
pub fn is_safe_file_name(file: &str) -> bool {
    if file.is_empty() || file.len() > 181 || file.contains("..") {
        return false;
    }
    if file.contains('/') || file.contains('\\') || file.contains(':') {
        return false;
    }
    let allowed = file
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
        && file
            .chars()
            .next()
            .map(|c| c.is_ascii_alphanumeric())
            .unwrap_or(false);
    allowed && file.ends_with(".tar.zst")
}

pub fn expected_component_file(version: &str, id: &str, platform: &str) -> Result<String, String> {
    if !is_plain_version(version) {
        return Err(format!("not a plain x.y.z version: {version}"));
    }
    if !COMPONENT_IDS.contains(&id) {
        return Err(format!("unknown component: {id}"));
    }
    let ext = archive_extension(platform)?;
    Ok(format!("Penny-{version}-{id}-{platform}.{ext}"))
}

pub fn is_safe_manifest_file(file: &str) -> bool {
    matches!(file, "update-manifest.json" | "update-manifest.json.sig")
}

/// Stable GitHub download URL built from the manifest tag and validated file name.
pub fn download_url(repo: &str, tag: &str, file: &str) -> Result<String, String> {
    let version = tag.strip_prefix('v').unwrap_or(tag);
    if !is_plain_version(version) || tag != format!("v{version}") {
        return Err(format!("invalid tag: {tag}"));
    }
    if !is_safe_file_name(file) && !is_safe_manifest_file(file) {
        return Err(format!("unsafe component file: {file}"));
    }
    if repo.split('/').count() != 2 || repo.contains("https://") {
        return Err(format!("invalid repo: {repo}"));
    }
    Ok(format!(
        "https://github.com/{repo}/releases/download/{tag}/{file}"
    ))
}

pub fn validate_manifest(manifest: &Manifest) -> Result<(), String> {
    if manifest.schema != MANIFEST_SCHEMA {
        return Err("unsupported manifest schema".into());
    }
    if !is_plain_version(&manifest.version) {
        return Err(format!("invalid manifest version: {}", manifest.version));
    }
    if manifest.tag != format!("v{}", manifest.version) {
        return Err("manifest tag must equal v<version>".into());
    }
    if !is_plain_version(&manifest.min_launcher) {
        return Err("minLauncher must be x.y.z".into());
    }
    if manifest.published_at.trim().is_empty() {
        return Err("publishedAt is required".into());
    }
    if manifest.components.is_empty() {
        return Err("manifest has no components".into());
    }
    if manifest.db_schema.max == 0 {
        return Err("dbSchema.max must be a positive integer".into());
    }
    let mut seen = HashSet::new();
    for component in &manifest.components {
        if !COMPONENT_IDS.contains(&component.id.as_str()) {
            return Err(format!("unknown component id: {}", component.id));
        }
        if !PLATFORM_ARCHES.contains(&component.platform.as_str()) {
            return Err(format!("unknown platform: {}", component.platform));
        }
        if !is_safe_file_name(&component.file) {
            return Err(format!("unsafe component file name: {}", component.file));
        }
        let expected = expected_component_file(&manifest.version, &component.id, &component.platform)?;
        if component.file != expected {
            return Err(format!(
                "component file {} does not match {expected}",
                component.file
            ));
        }
        if component.sha256.len() != 64
            || !component
                .sha256
                .chars()
                .all(|c| c.is_ascii_hexdigit() && !c.is_ascii_uppercase())
        {
            return Err(format!("component {} sha256 is invalid", component.id));
        }
        if component.size == 0 {
            return Err(format!("component {} size is invalid", component.id));
        }
        if component.version.trim().is_empty() {
            return Err(format!("component {} version is required", component.id));
        }
        let key = format!("{}:{}", component.id, component.platform);
        if !seen.insert(key.clone()) {
            return Err(format!("duplicate component {key}"));
        }
    }
    // Every advertised platform must carry the complete component set.
    let mut platforms: Vec<&str> = manifest
        .components
        .iter()
        .map(|component| component.platform.as_str())
        .collect();
    platforms.sort_unstable();
    platforms.dedup();
    for platform in platforms {
        for id in COMPONENT_IDS {
            if !seen.contains(&format!("{id}:{platform}")) {
                return Err(format!("incomplete component set: missing {id} for {platform}"));
            }
        }
    }
    Ok(())
}

/// Extracts the raw 32-byte Ed25519 key from the SPKI DER base64 constant.
pub fn public_key_bytes(b64: &str) -> Result<[u8; 32], String> {
    let der = base64::engine::general_purpose::STANDARD
        .decode(b64.trim())
        .map_err(|_| "release public key is not base64".to_string())?;
    if der.len() != 44
        || &der[..12]
            != &[
                0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00,
            ][..]
    {
        return Err("release public key has an unexpected encoding".into());
    }
    let mut raw = [0u8; 32];
    raw.copy_from_slice(&der[12..44]);
    Ok(raw)
}

pub fn verify_signature(message: &[u8], signature_b64: &str, public_key_b64: &str) -> Result<(), String> {
    let raw = public_key_bytes(public_key_b64)?;
    let key = VerifyingKey::from_bytes(&raw).map_err(|_| "invalid release public key".to_string())?;
    let signature_bytes = base64::engine::general_purpose::STANDARD
        .decode(signature_b64.trim())
        .map_err(|_| "manifest signature is not base64".to_string())?;
    let signature = Signature::from_slice(&signature_bytes)
        .map_err(|_| "manifest signature has the wrong size".to_string())?;
    key.verify(message, &signature)
        .map_err(|_| "manifest signature is missing or invalid".to_string())
}

/// Verifies the signature first, then parses and validates every manifest field.
pub fn verify_manifest_bytes(
    manifest_bytes: &[u8],
    signature_b64: &str,
    public_key_b64: &str,
) -> Result<Manifest, String> {
    verify_signature(manifest_bytes, signature_b64, public_key_b64)?;
    let manifest: Manifest =
        serde_json::from_slice(manifest_bytes).map_err(|error| format!("manifest JSON: {error}"))?;
    validate_manifest(&manifest)?;
    Ok(manifest)
}

pub fn sha256_file(path: &Path) -> Result<String, String> {
    use std::io::Read;
    let mut hasher = Sha256::new();
    let mut file = fs::File::open(path).map_err(|error| error.to_string())?;
    let mut buffer = [0u8; 64 * 1024];
    loop {
        let read = file.read(&mut buffer).map_err(|error| error.to_string())?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
    }
    let digest = hasher.finalize();
    Ok(digest.iter().map(|b| format!("{b:02x}")).collect())
}

/// Verifies a downloaded archive before extraction or reuse.
pub fn verify_component_file(path: &Path, expected_sha: &str, expected_size: u64) -> Result<(), String> {
    let metadata = fs::metadata(path).map_err(|error| format!("missing component: {error}"))?;
    if !metadata.is_file() {
        return Err("component is not a regular file".into());
    }
    if metadata.len() != expected_size {
        return Err(format!(
            "size mismatch for {}: expected {expected_size}, got {}",
            path.display(),
            metadata.len()
        ));
    }
    let actual = sha256_file(path)?;
    if !actual.eq_ignore_ascii_case(expected_sha) {
        return Err(format!("checksum mismatch for {}", path.display()));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::Signer;

    fn sample_manifest() -> Manifest {
        let components = COMPONENT_IDS
            .iter()
            .map(|id| Component {
                id: (*id).into(),
                platform: "win32-x64".into(),
                version: "4.1.0".into(),
                file: expected_component_file("4.1.0", id, "win32-x64").unwrap(),
                sha256: "a".repeat(64),
                size: 42,
            })
            .collect();
        Manifest {
            schema: 1,
            version: "4.1.0".into(),
            tag: "v4.1.0".into(),
            published_at: "2026-12-22T10:00:00.000Z".into(),
            min_launcher: "1.0.0".into(),
            components,
            db_schema: DbSchema { max: 46 },
        }
    }

    #[test]
    fn validates_a_well_formed_manifest() {
        let manifest = sample_manifest();
        assert!(validate_manifest(&manifest).is_ok());
    }

    #[test]
    fn rejects_unknown_fields_urls_and_paths() {
        let json = r#"{"schema":1,"version":"4.1.0","tag":"v4.1.0","publishedAt":"2026-12-22T10:00:00Z","minLauncher":"1.0.0","components":[],"dbSchema":{"max":0},"url":"https://evil.example"}"#;
        let parsed: Result<Manifest, _> = serde_json::from_str(json);
        assert!(parsed.is_err());

        let mut manifest = sample_manifest();
        manifest.components[0].file = "https://evil.example/a.tar.zst".into();
        assert!(validate_manifest(&manifest).is_err());

        let mut manifest = sample_manifest();
        manifest.components[0].file = "../evil.tar.zst".into();
        assert!(validate_manifest(&manifest).is_err());

        let mut manifest = sample_manifest();
        manifest.components[0].file = "C:\\evil.tar.zst".into();
        assert!(validate_manifest(&manifest).is_err());

        let mut manifest = sample_manifest();
        manifest.components[0].file = "Penny-4.1.0-server-win32-x64.zip".into();
        assert!(validate_manifest(&manifest).is_err());

        let mut manifest = sample_manifest();
        manifest.tag = "v9.9.9".into();
        assert!(validate_manifest(&manifest).is_err());

        let mut manifest = sample_manifest();
        let duplicate = manifest.components[0].clone();
        manifest.components.push(duplicate);
        assert!(validate_manifest(&manifest).is_err());

        let mut manifest = sample_manifest();
        manifest.components.retain(|component| component.id != "launcher");
        assert!(validate_manifest(&manifest).is_err());

        let mut manifest = sample_manifest();
        manifest.db_schema.max = 0;
        assert!(validate_manifest(&manifest).is_err());
    }

    #[test]
    fn rejects_http_free_but_bad_file_names() {
        assert!(is_safe_file_name("Penny-4.1.0-server-win32-x64.tar.zst"));
        assert!(is_safe_file_name("Penny-4.1.0-server-linux-x64.tar.zst"));
        assert!(is_safe_file_name("Penny-4.1.0-launcher-linux-x64.tar.zst"));
        assert!(!is_safe_file_name("https://github.com/x/y.tar.zst"));
        assert!(!is_safe_file_name("../x.tar.zst"));
        assert!(!is_safe_file_name("a/b.tar.zst"));
        assert!(!is_safe_file_name("a\\b.tar.zst"));
        assert!(!is_safe_file_name("Penny Setup 4.1.0.exe"));
        assert!(!is_safe_file_name("Penny-4.1.0-server-win32-x64.zip"));
    }

    #[test]
    fn supports_only_windows_and_linux_x64() {
        assert_eq!(PLATFORM_ARCHES, ["win32-x64", "linux-x64"]);
        assert!(expected_component_file("4.1.0", "server", "linux-x64").is_ok());
        assert!(expected_component_file("4.1.0", "server", "darwin-arm64").is_err());
        assert!(expected_component_file("4.1.0", "server", "linux-arm64").is_err());
        assert!(expected_component_file("4.1.0", "launcher", "win32-x64").is_ok());
    }

    #[test]
    fn builds_download_url_only_from_validated_tag_and_file() {
        assert_eq!(
            download_url("Sergey-Bar/Penny", "v4.1.0", "Penny-4.1.0-server-win32-x64.tar.zst").unwrap(),
            "https://github.com/Sergey-Bar/Penny/releases/download/v4.1.0/Penny-4.1.0-server-win32-x64.tar.zst"
        );
        assert!(download_url("Sergey-Bar/Penny", "v4.1.0/../x", "Penny-4.1.0-server-win32-x64.tar.zst").is_err());
        assert!(download_url("Sergey-Bar/Penny", "v4.1.0", "../evil.tar.zst").is_err());
        assert!(download_url("https://evil", "v4.1.0", "Penny-4.1.0-server-win32-x64.tar.zst").is_err());
    }

    #[test]
    fn verifies_signatures_before_trusting_fields() {
        let signing = ed25519_dalek::SigningKey::from_bytes(&[7u8; 32]);
        let verifying = signing.verifying_key();
        let mut raw = [0u8; 32];
        raw.copy_from_slice(verifying.as_bytes());
        let mut der = vec![0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00];
        der.extend_from_slice(&raw);
        let public_b64 = base64::engine::general_purpose::STANDARD.encode(der);

        let text = serde_json::to_vec(&sample_manifest()).unwrap();
        let signature = signing.sign(&text);
        let sig_b64 = base64::engine::general_purpose::STANDARD.encode(signature.to_bytes());
        let parsed = verify_manifest_bytes(&text, &sig_b64, &public_b64).unwrap();
        assert_eq!(parsed.version, "4.1.0");

        let tampered = String::from_utf8(text.clone()).unwrap().replace("4.1.0", "4.1.1");
        assert!(verify_manifest_bytes(tampered.as_bytes(), &sig_b64, &public_b64).is_err());
        assert!(verify_manifest_bytes(&text, "not base64", &public_b64).is_err());
        // The production key must not verify a signature by another key.
        assert!(verify_manifest_bytes(&text, &sig_b64, RELEASE_PUBLIC_KEY_B64).is_err());
    }

    #[test]
    fn verifies_size_and_sha256_of_a_component_before_use() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("component.tar.zst");
        fs::write(&file, b"hello world").unwrap();
        let digest = sha256_file(&file).unwrap();
        assert!(verify_component_file(&file, &digest, 11).is_ok());
        assert!(verify_component_file(&file, &digest, 12).is_err());
        assert!(verify_component_file(&file, &"0".repeat(64), 11).is_err());
        assert!(verify_component_file(&dir.path().join("missing.tar.zst"), &digest, 11).is_err());
    }
}
