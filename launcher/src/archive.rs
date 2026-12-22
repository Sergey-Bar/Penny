use std::fs;
use std::io;
use std::path::{Component as PathComponent, Path, PathBuf};

/// Resolves a relative archive entry inside `destination`, rejecting absolute paths, drive
/// letters, NUL, `..` segments and anything that would escape the destination.
pub fn safe_join(destination: &Path, entry: &str) -> Result<PathBuf, String> {
    if entry.is_empty() || entry.contains('\0') {
        return Err(format!("unsafe archive path: {entry}"));
    }
    let normalized = entry.replace('\\', "/");
    if normalized.starts_with('/') || normalized.starts_with("//") {
        return Err(format!("unsafe archive path: {entry}"));
    }
    let bytes = normalized.as_bytes();
    if bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
        return Err(format!("unsafe archive path: {entry}"));
    }
    let root = destination.to_path_buf();
    let mut out = root.clone();
    for component in Path::new(&normalized).components() {
        match component {
            PathComponent::Normal(part) => out.push(part),
            PathComponent::CurDir => {}
            PathComponent::ParentDir | PathComponent::RootDir | PathComponent::Prefix(_) => {
                return Err(format!("unsafe archive path: {entry}"));
            }
        }
    }
    if out == root {
        return Err(format!("unsafe archive path: {entry}"));
    }
    if !out.starts_with(&root) {
        return Err(format!("archive path escapes destination: {entry}"));
    }
    Ok(out)
}

/// A symlink target from the archive must stay inside the extraction destination.
pub fn safe_link_target(destination: &Path, link_path: &Path, target: &str) -> Result<PathBuf, String> {
    if target.is_empty() || target.contains('\0') {
        return Err("symlink has an empty target".into());
    }
    let normalized = target.replace('\\', "/");
    if normalized.starts_with('/') || (normalized.len() >= 2 && normalized.as_bytes()[1] == b':') {
        return Err(format!("symlink escapes destination: {target}"));
    }
    let parent = link_path.parent().unwrap_or(destination);
    let mut resolved = parent.to_path_buf();
    for component in Path::new(&normalized).components() {
        match component {
            PathComponent::Normal(part) => resolved.push(part),
            PathComponent::CurDir => {}
            PathComponent::ParentDir => {
                if !resolved.pop() || !resolved.starts_with(destination) {
                    return Err(format!("symlink escapes destination: {target}"));
                }
            }
            _ => return Err(format!("symlink escapes destination: {target}")),
        }
    }
    if !resolved.starts_with(destination) {
        return Err(format!("symlink escapes destination: {target}"));
    }
    Ok(resolved)
}

/// Extracts a ZIP (Windows) or tar.zst (macOS/Linux) into `destination` after validating every
/// entry path and symlink target.
pub fn extract_archive(archive_path: &Path, destination: &Path, platform: &str) -> Result<(), String> {
    fs::create_dir_all(destination).map_err(|error| error.to_string())?;
    if platform.starts_with("win32") {
        extract_zip(archive_path, destination)
    } else {
        extract_tar_zst(archive_path, destination)
    }
}

fn extract_zip(archive_path: &Path, destination: &Path) -> Result<(), String> {
    let file = fs::File::open(archive_path).map_err(|error| error.to_string())?;
    let mut archive = zip::ZipArchive::new(file).map_err(|error| error.to_string())?;
    for index in 0..archive.len() {
        let mut entry = archive.by_index(index).map_err(|error| error.to_string())?;
        let raw_name = entry.name().to_string();
        if raw_name.ends_with('/') {
            let trimmed = raw_name.trim_start_matches("./").trim_end_matches('/');
            if trimmed.is_empty() || trimmed == "." {
                continue;
            }
            let _ = safe_join(destination, trimmed)
                .and_then(|path| fs::create_dir_all(path).map_err(|error| error.to_string()));
            continue;
        }
        let out_path = safe_join(destination, &raw_name)?;
        if entry.unix_mode().map(|mode| (mode & 0o170000) == 0o120000).unwrap_or(false) {
            return Err(format!("symlink entries are not allowed in zip: {raw_name}"));
        }
        if let Some(parent) = out_path.parent() {
            fs::create_dir_all(parent).map_err(|error| error.to_string())?;
        }
        let mut out = fs::File::create(&out_path).map_err(|error| error.to_string())?;
        io::copy(&mut entry, &mut out).map_err(|error| error.to_string())?;
        #[cfg(unix)]
        if let Some(mode) = entry.unix_mode() {
            use std::os::unix::fs::PermissionsExt;
            let _ = fs::set_permissions(&out_path, fs::Permissions::from_mode(mode & 0o777));
        }
    }
    Ok(())
}

fn extract_tar_zst(archive_path: &Path, destination: &Path) -> Result<(), String> {
    let file = fs::File::open(archive_path).map_err(|error| error.to_string())?;
    let decoder = zstd::stream::read::Decoder::new(file).map_err(|error| error.to_string())?;
    let mut archive = tar::Archive::new(decoder);
    let entries = archive.entries().map_err(|error| error.to_string())?;
    for entry in entries {
        let mut entry = entry.map_err(|error| error.to_string())?;
        let entry_type = entry.header().entry_type();
        let raw_path = entry.path().map_err(|error| error.to_string())?.into_owned();
        let name = raw_path.to_string_lossy().replace('\\', "/");
        let normalized_name = name.trim_start_matches("./").trim_end_matches('/');
        if normalized_name.is_empty() || normalized_name == "." {
            continue;
        }
        let out_path = safe_join(destination, &name)?;
        match entry_type {
            tar::EntryType::Directory => {
                fs::create_dir_all(&out_path).map_err(|error| error.to_string())?;
            }
            tar::EntryType::Symlink => {
                let target = entry
                    .link_name()
                    .map_err(|error| error.to_string())?
                    .ok_or_else(|| format!("symlink has no target: {name}"))?
                    .to_string_lossy()
                    .replace('\\', "/");
                let resolved = safe_link_target(destination, &out_path, &target)?;
                if let Some(parent) = out_path.parent() {
                    fs::create_dir_all(parent).map_err(|error| error.to_string())?;
                }
                let _ = fs::remove_file(&out_path);
                #[cfg(unix)]
                std::os::unix::fs::symlink(&resolved, &out_path).map_err(|error| error.to_string())?;
                #[cfg(not(unix))]
                let _ = resolved;
            }
            tar::EntryType::Regular | tar::EntryType::Continuous => {
                if let Some(parent) = out_path.parent() {
                    fs::create_dir_all(parent).map_err(|error| error.to_string())?;
                }
                let mut out = fs::File::create(&out_path).map_err(|error| error.to_string())?;
                io::copy(&mut entry, &mut out).map_err(|error| error.to_string())?;
                #[cfg(unix)]
                if let Ok(mode) = entry.header().mode() {
                    use std::os::unix::fs::PermissionsExt;
                    let _ = fs::set_permissions(&out_path, fs::Permissions::from_mode(mode & 0o777));
                }
            }
            tar::EntryType::HardLink => {
                let target = entry
                    .link_name()
                    .map_err(|error| error.to_string())?
                    .ok_or_else(|| format!("hard link has no target: {name}"))?
                    .to_string_lossy()
                    .replace('\\', "/");
                let target_path = safe_join(destination, &target)?;
                if let Some(parent) = out_path.parent() {
                    fs::create_dir_all(parent).map_err(|error| error.to_string())?;
                }
                let _ = fs::remove_file(&out_path);
                fs::copy(&target_path, &out_path).map_err(|error| error.to_string())?;
            }
            other => {
                return Err(format!("unsupported archive entry type {other:?} for {name}"));
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn safe_join_blocks_traversal_and_absolute_paths() {
        let root = Path::new("/tmp/penny/version");
        assert_eq!(
            safe_join(root, "server/server.js").unwrap(),
            PathBuf::from("/tmp/penny/version/server/server.js")
        );
        assert!(safe_join(root, "../outside").is_err());
        assert!(safe_join(root, "a/../../outside").is_err());
        assert!(safe_join(root, "/etc/passwd").is_err());
        assert!(safe_join(root, "C:\\Windows\\evil").is_err());
        assert!(safe_join(root, "a\\..\\..\\x").is_err());
        assert!(safe_join(root, "a\0b").is_err());
        assert!(safe_join(root, "").is_err());
        assert!(safe_join(root, ".").is_err());
    }

    #[test]
    fn safe_link_target_blocks_escaping_symlinks() {
        let root = Path::new("/tmp/penny/version");
        let link = root.join("app/link");
        assert!(safe_link_target(root, &link, "../server.js").is_ok());
        assert!(safe_link_target(root, &link, "../../etc/passwd").is_err());
        assert!(safe_link_target(root, &link, "/etc/passwd").is_err());
        assert!(safe_link_target(root, &link, "").is_err());
    }
}
