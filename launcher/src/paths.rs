use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

pub fn app_data_dir(platform: &str, env: &BTreeMap<String, String>) -> PathBuf {
    if platform.starts_with("win32") {
        if let Some(appdata) = env.get("APPDATA").filter(|value| !value.is_empty()) {
            return PathBuf::from(appdata.as_str()).join("Penny");
        }
        if let Some(profile) = env.get("USERPROFILE").filter(|value| !value.is_empty()) {
            return PathBuf::from(profile.as_str()).join("AppData/Roaming/Penny");
        }
        return PathBuf::from("Penny");
    }
    let home = env.get("HOME").cloned().unwrap_or_default();
    if let Some(xdg) = env.get("XDG_DATA_HOME").filter(|value| !value.is_empty()) {
        return PathBuf::from(xdg.as_str()).join("Penny");
    }
    PathBuf::from(home.as_str()).join(".local/share/Penny")
}

/// User data stays in place; the launcher never migrates, moves or deletes it.
pub fn data_dir(platform: &str, env: &BTreeMap<String, String>) -> PathBuf {
    app_data_dir(platform, env).join("data")
}

/// The installation root is separate from user data so removing or updating the app never touches
/// `data`. Linux installs under `~/.local/lib/penny`, not `~/.local/share/Penny`.
pub fn install_dir(platform: &str, env: &BTreeMap<String, String>) -> PathBuf {
    if platform.starts_with("win32") {
        if let Some(local) = env.get("LOCALAPPDATA").filter(|value| !value.is_empty()) {
            return PathBuf::from(local.as_str()).join("Programs/Penny");
        }
        return app_data_dir(platform, env).join("Programs/Penny");
    }
    let home = env.get("HOME").cloned().unwrap_or_default();
    PathBuf::from(home).join(".local/lib/penny")
}

/// Legacy experimental Linux install root (`~/.local/share/Penny`). Only install files inside it are
/// moved to the new root; its `data/` folder is never touched.
pub fn legacy_install_dir(platform: &str, env: &BTreeMap<String, String>) -> Option<PathBuf> {
    if platform.starts_with("win32") {
        return None;
    }
    Some(app_data_dir(platform, env))
}

pub fn component_dir(root: &Path, version: &str, component: &str) -> PathBuf {
    root.join("versions").join(version).join(component)
}

pub fn cache_dir(root: &Path) -> PathBuf {
    root.join("cache")
}

pub fn staging_dir(root: &Path, version: &str) -> PathBuf {
    root.join("staging").join(version)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn env(pairs: &[(&str, &str)]) -> BTreeMap<String, String> {
        pairs
            .iter()
            .map(|(key, value)| (key.to_string(), value.to_string()))
            .collect()
    }

    #[test]
    fn keeps_existing_windows_data_location() {
        let windows = env(&[("APPDATA", "C:/Users/Test/AppData/Roaming")]);
        assert_eq!(
            data_dir("win32-x64", &windows),
            PathBuf::from("C:/Users/Test/AppData/Roaming/Penny/data")
        );
        assert_eq!(
            install_dir("win32-x64", &env(&[("LOCALAPPDATA", "C:/Users/Test/AppData/Local")])),
            PathBuf::from("C:/Users/Test/AppData/Local/Programs/Penny")
        );
    }

    #[test]
    fn resolves_linux_location_separate_from_data() {
        let linux = env(&[("HOME", "/home/penny")]);
        assert_eq!(data_dir("linux-x64", &linux), PathBuf::from("/home/penny/.local/share/Penny/data"));
        assert_eq!(install_dir("linux-x64", &linux), PathBuf::from("/home/penny/.local/lib/penny"));
        assert!(!install_dir("linux-x64", &linux).starts_with(data_dir("linux-x64", &linux).parent().unwrap().to_path_buf().join("data")));
    }

    #[test]
    fn component_directories_live_under_the_version() {
        let root = Path::new("/opt/penny");
        assert_eq!(
            component_dir(root, "4.1.0", "server"),
            PathBuf::from("/opt/penny/versions/4.1.0/server")
        );
    }
}
