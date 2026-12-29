#![cfg_attr(all(target_os = "windows", feature = "gui"), windows_subsystem = "windows")]
use std::env;

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    if args.iter().any(|arg| arg == "--uninstall") {
        let platform = match penny_launcher::install::platform_key() {
            Ok(platform) => platform,
            Err(error) => {
                eprintln!("Penny launcher: {error}");
                std::process::exit(1);
            }
        };
        let root = env::var("PENNY_INSTALL_DIR")
            .ok()
            .filter(|value| !value.trim().is_empty())
            .map(std::path::PathBuf::from)
            .unwrap_or_else(|| penny_launcher::install::default_install_root(&platform));
        let data = penny_launcher::install::default_data_dir(&platform);
        let delete_data = args.iter().any(|arg| arg == "--delete-data");
        let assume_yes = args
            .iter()
            .any(|arg| arg == "--yes" || arg == "--silent" || arg == "/S");
        match penny_launcher::uninstall::uninstall(&root, &data, &platform, delete_data, assume_yes) {
            Ok(true) => std::process::exit(0),
            Ok(false) => std::process::exit(0),
            Err(error) => {
                eprintln!("Penny uninstaller: {error}");
                std::process::exit(1);
            }
        }
    }
    penny_launcher::app::run(None);
}
