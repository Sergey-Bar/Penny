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

pub const MAX_ARCHIVE_ENTRIES: u64 = 200_000;
pub const MAX_EXPANDED_BYTES: u64 = 8 * 1024 * 1024 * 1024;
pub const MAX_EXPANSION_RATIO: u64 = 250;
const RATIO_SLACK_BYTES: u64 = 1024 * 1024 * 1024;

/// Extracts a tar.zst component archive into `destination` after validating every entry path,
/// entry count, expanded size/ratio, and symlink target. Directories and regular files are written
/// before links so link validation always sees real extracted paths, never just lexical text.
pub fn extract_archive(
    archive_path: &Path,
    destination: &Path,
    _platform: &str,
) -> Result<(), String> {
    fs::create_dir_all(destination).map_err(|error| error.to_string())?;
    let canonical_root = fs::canonicalize(destination).map_err(|error| error.to_string())?;
    let compressed_size = fs::metadata(archive_path)
        .map_err(|error| error.to_string())?
        .len();
    let max_expanded = MAX_EXPANDED_BYTES.min(
        compressed_size
            .saturating_mul(MAX_EXPANSION_RATIO)
            .saturating_add(RATIO_SLACK_BYTES),
    );
    let mut expanded = 0u64;
    extract_pass(
        archive_path,
        destination,
        &canonical_root,
        false,
        &mut expanded,
        max_expanded,
    )?;
    extract_pass(
        archive_path,
        destination,
        &canonical_root,
        true,
        &mut expanded,
        max_expanded,
    )?;
    Ok(())
}

fn ensure_real_path_inside(root: &Path, candidate: &Path) -> Result<(), String> {
    let mut cursor = candidate.to_path_buf();
    loop {
        if cursor.exists() {
            let real = fs::canonicalize(&cursor).map_err(|error| error.to_string())?;
            if real != root && !real.starts_with(root) {
                return Err(format!(
                    "archive entry escapes destination: {}",
                    candidate.display()
                ));
            }
            return Ok(());
        }
        if !cursor.pop() {
            return Err(format!(
                "archive entry has no existing parent: {}",
                candidate.display()
            ));
        }
    }
}

fn extract_pass(
    archive_path: &Path,
    destination: &Path,
    canonical_root: &Path,
    links_only: bool,
    expanded: &mut u64,
    max_expanded: u64,
) -> Result<(), String> {
    let file = fs::File::open(archive_path).map_err(|error| error.to_string())?;
    let decoder = zstd::stream::read::Decoder::new(file).map_err(|error| error.to_string())?;
    let mut archive = tar::Archive::new(decoder);
    let entries = archive.entries().map_err(|error| error.to_string())?;
    let mut count = 0u64;
    for entry in entries {
        count += 1;
        if count > MAX_ARCHIVE_ENTRIES {
            return Err(format!(
                "archive has more than {MAX_ARCHIVE_ENTRIES} entries"
            ));
        }
        let mut entry = entry.map_err(|error| error.to_string())?;
        let entry_type = entry.header().entry_type();
        let raw_path = entry.path().map_err(|error| error.to_string())?.into_owned();
        let name = raw_path.to_string_lossy().replace('\\', "/");
        let normalized_name = name.trim_start_matches("./").trim_end_matches('/');
        if normalized_name.is_empty() || normalized_name == "." {
            continue;
        }
        let out_path = safe_join(destination, &name)?;
        let is_link = matches!(entry_type, tar::EntryType::Symlink | tar::EntryType::Link);
        if links_only != is_link {
            continue;
        }
        match entry_type {
            tar::EntryType::Directory => {
                fs::create_dir_all(&out_path).map_err(|error| error.to_string())?;
                ensure_real_path_inside(canonical_root, &out_path)?;
            }
            tar::EntryType::Regular | tar::EntryType::Continuous => {
                if let Some(parent) = out_path.parent() {
                    fs::create_dir_all(parent).map_err(|error| error.to_string())?;
                    ensure_real_path_inside(canonical_root, parent)?;
                }
                let declared = entry.header().size().unwrap_or(0);
                *expanded = expanded.saturating_add(declared);
                if *expanded > max_expanded {
                    return Err("archive expands beyond the allowed size".into());
                }
                let mut out = fs::File::create(&out_path).map_err(|error| error.to_string())?;
                let copied = io::copy(&mut entry, &mut out).map_err(|error| error.to_string())?;
                if copied != declared {
                    return Err(format!("truncated archive entry: {name}"));
                }
                #[cfg(unix)]
                if let Ok(mode) = entry.header().mode() {
                    use std::os::unix::fs::PermissionsExt;
                    let _ = fs::set_permissions(&out_path, fs::Permissions::from_mode(mode & 0o777));
                }
            }
            tar::EntryType::Symlink => {
                let target = entry
                    .link_name()
                    .map_err(|error| error.to_string())?
                    .ok_or_else(|| format!("symlink has no target: {name}"))?
                    .to_string_lossy()
                    .replace('\\', "/");
                let resolved = safe_link_target(destination, &out_path, &target)?;
                // Resolve the target against real extracted paths, not only lexical text.
                ensure_real_path_inside(canonical_root, &resolved)?;
                if let Some(parent) = out_path.parent() {
                    fs::create_dir_all(parent).map_err(|error| error.to_string())?;
                    ensure_real_path_inside(canonical_root, parent)?;
                }
                let _ = fs::remove_file(&out_path);
                let _ = fs::remove_dir_all(&out_path);
                #[cfg(unix)]
                std::os::unix::fs::symlink(&resolved, &out_path)
                    .map_err(|error| error.to_string())?;
                #[cfg(not(unix))]
                {
                    // Windows without Developer Mode cannot create symlinks. Never silently drop
                    // a required runtime link: copy the real target instead, or fail.
                    if resolved.is_dir() {
                        copy_tree(&resolved, &out_path)?;
                    } else if resolved.is_file() {
                        fs::copy(&resolved, &out_path).map_err(|error| error.to_string())?;
                    } else {
                        return Err(format!(
                            "symlink target is missing during extraction: {name} -> {target}"
                        ));
                    }
                }
            }
            tar::EntryType::Link => {
                let target = entry
                    .link_name()
                    .map_err(|error| error.to_string())?
                    .ok_or_else(|| format!("hard link has no target: {name}"))?
                    .to_string_lossy()
                    .replace('\\', "/");
                let target_path = safe_join(destination, &target)?;
                if let Some(parent) = out_path.parent() {
                    fs::create_dir_all(parent).map_err(|error| error.to_string())?;
                    ensure_real_path_inside(canonical_root, parent)?;
                }
                let real_target = fs::canonicalize(&target_path).map_err(|error| {
                    format!("hard link target is missing for {name}: {error}")
                })?;
                if !real_target.starts_with(canonical_root) {
                    return Err(format!("hard link escapes destination: {name}"));
                }
                if !real_target.is_file() {
                    return Err(format!("hard link target is not a regular file: {name}"));
                }
                let _ = fs::remove_file(&out_path);
                fs::copy(&real_target, &out_path).map_err(|error| error.to_string())?;
            }
            other => {
                return Err(format!("unsupported archive entry type {other:?} for {name}"));
            }
        }
    }
    Ok(())
}

#[cfg(not(unix))]
fn copy_tree(from: &Path, to: &Path) -> Result<(), String> {
    fs::create_dir_all(to).map_err(|error| error.to_string())?;
    for entry in fs::read_dir(from).map_err(|error| error.to_string())? {
        let entry = entry.map_err(|error| error.to_string())?;
        let source = entry.path();
        let target = to.join(entry.file_name());
        if source.is_dir() {
            copy_tree(&source, &target)?;
        } else {
            fs::copy(&source, &target).map_err(|error| error.to_string())?;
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
