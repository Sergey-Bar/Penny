#![cfg_attr(all(target_os = "windows", feature = "gui"), windows_subsystem = "windows")]
use std::env;

fn resolve_uninstall_root(
    platform: &str,
    args: &[String],
) -> (std::path::PathBuf, bool) {
    let from_arg = args.iter().find_map(|arg| {
        arg.strip_prefix("--install-dir=")
            .map(|value| value.trim_matches('"'))
            .filter(|value| !value.is_empty())
            .map(std::path::PathBuf::from)
    });
    if let Some(path) = from_arg {
        return (path, true);
    }
    let from_env = env::var("PENNY_INSTALL_DIR")
        .ok()
        .filter(|value| !value.trim().is_empty())
        .map(std::path::PathBuf::from);
    let from_exe = env::current_exe()
        .ok()
        .and_then(|path| path.parent().map(std::path::Path::to_path_buf))
        .filter(|dir| {
            dir.join(".penny-install.json").is_file()
                || dir.join("state.json").is_file()
                || dir.join("install.json").is_file()
        });
    let explicit = from_env.is_some();
    let root = from_env
        .or_else(|| {
            from_exe
                .as_ref()
                .and_then(|dir| penny_launcher::install::recorded_install_root(dir))
        })
        .or(from_exe)
        .unwrap_or_else(|| penny_launcher::install::default_install_root(platform));
    (root, explicit)
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    if args.first().map(String::as_str) == Some("--self-update-helper") {
        let result = match (args.get(1), args.get(2), args.get(3)) {
            (Some(root), Some(new_binary), Some(pid)) => pid
                .parse::<u32>()
                .map_err(|_| "invalid parent pid".to_string())
                .and_then(|pid| {
                    penny_launcher::self_update::run_swap_helper(
                        std::path::Path::new(root),
                        std::path::Path::new(new_binary),
                        pid,
                    )
                }),
            _ => Err("usage: --self-update-helper <root> <new-binary> <parent-pid>".to_string()),
        };
        match result {
            Ok(()) => std::process::exit(0),
            Err(error) => {
                eprintln!("Penny self-update helper: {error}");
                std::process::exit(1);
            }
        }
    }
    if args.first().map(String::as_str) == Some("--finish-uninstall") {
        let root = args.get(1).cloned().unwrap_or_default();
        let pid = args
            .get(2)
            .and_then(|value| value.parse::<u32>().ok())
            .unwrap_or(0);
        let data = args
            .iter()
            .position(|arg| arg == "--delete-data-verified")
            .and_then(|index| args.get(index + 1))
            .map(std::path::PathBuf::from);
        match penny_launcher::uninstall::finish_uninstall_helper(
            std::path::Path::new(&root),
            data.as_deref(),
            pid,
        ) {
            Ok(()) => std::process::exit(0),
            Err(error) => {
                eprintln!("Penny uninstall helper: {error}");
                std::process::exit(1);
            }
        }
    }
    if args.iter().any(|arg| arg == "--uninstall") {
        let platform = match penny_launcher::install::platform_key() {
            Ok(platform) => platform,
            Err(error) => {
                eprintln!("Penny launcher: {error}");
                std::process::exit(1);
            }
        };
        let (root, explicit_root) = resolve_uninstall_root(&platform, &args);
        let data = penny_launcher::install::default_data_dir(&platform);
        let delete_data = args.iter().any(|arg| arg == "--delete-data");
        let assume_yes = args
            .iter()
            .any(|arg| arg == "--yes" || arg == "-y");
        if delete_data && !assume_yes {
            eprintln!(
                "Penny uninstaller: --delete-data requires explicit --yes confirmation; nothing was deleted."
            );
            std::process::exit(1);
        }
        match penny_launcher::uninstall::uninstall_with_options(
            &root,
            &data,
            &platform,
            delete_data,
            assume_yes,
            explicit_root,
        ) {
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
