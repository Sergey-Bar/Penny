#![cfg_attr(all(target_os = "windows", feature = "gui"), windows_subsystem = "windows")]
use std::env;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::AtomicBool;

use penny_launcher::install::{
    default_data_dir, default_install_root, install_linux_shortcuts, install_windows_shortcuts,
    launcher_file_name, platform_key, run_install, InstallOptions, InstallResult, Progress, REPO,
};
use penny_launcher::manifest::RELEASE_PUBLIC_KEY_B64;
use penny_launcher::update::fetch_latest_manifest;

#[derive(Default)]
struct Args {
    uninstall: bool,
    delete_data: bool,
    silent: bool,
    assume_yes: bool,
    launch: bool,
    install: bool,
    repair: bool,
    downgrade: bool,
    force_run: bool,
    console: bool,
    help: bool,
    version: bool,
    install_dir: Option<PathBuf>,
}

fn parse_args(raw: &[String]) -> Args {
    let mut args = Args {
        launch: true,
        ..Default::default()
    };
    for arg in raw {
        let trimmed = arg.trim();
        let looks_like_flags = trimmed.starts_with('/');
        match trimmed {
            "--uninstall" | "-uninstall" => args.uninstall = true,
            "--delete-data" => args.delete_data = true,
            "--silent" | "/S" | "/s" | "-silent" => args.silent = true,
            "--console" => args.console = true,
            "--help" | "-h" | "/?" | "/help" | "--h" => args.help = true,
            "--version" | "-V" => args.version = true,
            "--yes" | "-y" => args.assume_yes = true,
            "--no-launch" => args.launch = false,
            "--launch" => args.launch = true,
            "--install" | "-install" => args.install = true,
            "--repair" => args.repair = true,
            "--downgrade" => args.downgrade = true,
            "--force-run" => args.force_run = true,
            other => {
                if let Some(value) = other.strip_prefix("--install-dir=") {
                    let value = value.trim_matches('"');
                    if !value.is_empty() {
                        args.install_dir = Some(PathBuf::from(value));
                    }
                } else if looks_like_flags {
                    for prefix in ["/D=", "/d=", "/DIR=", "/dir="] {
                        if let Some(value) = other.strip_prefix(prefix) {
                            if !value.is_empty() {
                                args.install_dir = Some(PathBuf::from(value.trim_matches('"')));
                            }
                        }
                    }
                }
            }
        }
    }
    args
}

fn print_usage() {
    println!(
        "Penny installer {}\n\n\
         Usage: Penny-Installer [options]\n\
         \n\
         --silent, /S            Install without a window\n\
         /D=<dir>, --install-dir=<dir>  Install location\n\
         --console               Console progress instead of the window\n\
         --no-launch             Do not launch Penny after installing\n\
         --repair                Repair an installed version\n\
         --downgrade             Allow installing an older release explicitly\n\
         --force-run             Open Penny after a silent install\n\
         --uninstall             Remove the app (keeps your data)\n\
         --delete-data           With --uninstall: also delete the data folder\n\
         --yes                   Assume yes for confirmation prompts\n\
         --help                  Show this help\n\
         --version               Show the installer version\n",
        env!("CARGO_PKG_VERSION")
    );
}

fn current_file_name() -> String {
    env::current_exe()
        .ok()
        .and_then(|path| path.file_name().map(|name| name.to_string_lossy().to_lowercase()))
        .unwrap_or_default()
}

fn is_launcher_name(name: &str) -> bool {
    name == "penny-launcher" || name == "penny-launcher.exe"
}

fn log_line(silent: bool, log: &mut Option<fs::File>, message: &str) {
    if !silent {
        println!("{message}");
    }
    if let Some(file) = log.as_mut() {
        let _ = writeln!(file, "{message}");
    }
}

fn launch_launcher(launcher: &Path, root: &Path) {
    let _ = Command::new(launcher).current_dir(root).spawn();
}

fn run_silent(root: &Path, platform: &str, args: &Args, quiet: bool) -> i32 {
    let log_path = env::temp_dir().join("Penny-installer.log");
    let mut log = fs::File::create(&log_path).ok();
    log_line(!quiet, &mut log, &format!("Penny installer started for {platform}"));
    let opts = InstallOptions {
        silent: quiet,
        repair: args.repair,
        downgrade: args.downgrade,
        force_run: args.force_run,
        // A silent/scripted install never opens the app unless asked explicitly.
        launch: if quiet { args.launch && args.force_run } else { args.launch },
    };
    let cancelled = AtomicBool::new(false);
    let last_phase = std::cell::RefCell::new(String::new());
    let log_cell = std::cell::RefCell::new(log.take());
    let result = run_install(
        root,
        platform,
        &opts,
        &|progress: Progress| {
            let mut phase = last_phase.borrow_mut();
            if progress.phase != phase.as_str() || !quiet {
                *phase = progress.phase.to_string();
                if !quiet {
                    println!("{}", progress.message);
                }
                if let Some(file) = log_cell.borrow_mut().as_mut() {
                    let _ = writeln!(
                        file,
                        "{}: {} ({})",
                        progress.phase, progress.message, progress.component
                    );
                }
            }
        },
        &cancelled,
    );
    log = log_cell.into_inner();
    match result {
        Ok(InstallResult::Installed { version, launcher }) => {
            log_line(!quiet, &mut log, &format!("Installed Penny {version} at {}", root.display()));
            log_line(!quiet, &mut log, "You can delete this installer file; Penny updates itself.");
            if opts.launch {
                launch_launcher(&launcher, root);
            }
            0
        }
        Ok(InstallResult::UpToDate { version, launcher }) => {
            log_line(!quiet, &mut log, &format!("Penny {version} is already installed (verified)."));
            log_line(!quiet, &mut log, "You can delete this installer file; Penny updates itself.");
            if opts.launch {
                launch_launcher(&launcher, root);
            }
            0
        }
        Ok(InstallResult::KeptNewer { installed, latest }) => {
            log_line(
                !quiet,
                &mut log,
                &format!(
                    "Installed Penny {installed} is newer than the latest published release {latest}; keeping it. Run with --downgrade to install {latest} explicitly."
                ),
            );
            0
        }
        Ok(InstallResult::Cancelled) => 2,
        Err(error) => {
            log_line(!quiet, &mut log, &format!("Penny installer error: {error}"));
            1
        }
    }
}

fn install_gui(root: &Path, platform: &str, args: &Args) -> i32 {
    #[cfg(feature = "gui")]
    {
        let opts = InstallOptions {
            silent: false,
            repair: args.repair,
            downgrade: args.downgrade,
            force_run: args.force_run,
            launch: args.launch,
        };
        match penny_launcher::wizard::run_installer(root.to_path_buf(), platform.to_string(), opts)
        {
            Ok(()) => 0,
            Err(error) => {
                penny_launcher::app::report_error(&error);
                1
            }
        }
    }
    #[cfg(not(feature = "gui"))]
    {
        let _ = (root, platform, args);
        eprintln!("This build has no installer window; run with --silent.");
        1
    }
}

fn run_uninstall(args: &Args, platform: &str) -> i32 {
    let explicit_root = args.install_dir.is_some();
    let root = args
        .install_dir
        .clone()
        .unwrap_or_else(|| default_install_root(platform));
    let data = default_data_dir(platform);
    if args.delete_data && !args.assume_yes {
        eprintln!(
            "Penny uninstaller: --delete-data requires explicit --yes confirmation; nothing was deleted."
        );
        return 1;
    }
    match penny_launcher::uninstall::uninstall_with_options(
        &root,
        &data,
        platform,
        args.delete_data,
        args.assume_yes,
        explicit_root,
    ) {
        Ok(true) => {
            println!(
                "Penny was uninstalled. {}",
                if args.delete_data {
                    "Your data folder was deleted."
                } else {
                    "Your data folder was kept."
                }
            );
            0
        }
        Ok(false) => {
            println!("Uninstall cancelled.");
            0
        }
        Err(error) => {
            eprintln!("Penny uninstaller: {error}");
            1
        }
    }
}

fn main() {
    let raw: Vec<String> = env::args().skip(1).collect();
    if raw.first().map(String::as_str) == Some("--finish-uninstall") {
        let root = raw.get(1).cloned().unwrap_or_default();
        let pid = raw
            .get(2)
            .and_then(|value| value.parse::<u32>().ok())
            .unwrap_or(0);
        let data = raw
            .iter()
            .position(|arg| arg == "--delete-data-verified")
            .and_then(|index| raw.get(index + 1))
            .map(PathBuf::from);
        match penny_launcher::uninstall::finish_uninstall_helper(
            Path::new(&root),
            data.as_deref(),
            pid,
        ) {
            Ok(()) => std::process::exit(0),
            Err(error) => {
                let _ = fs::write(
                    env::temp_dir().join("Penny-uninstall-error.txt"),
                    format!("{error}\n"),
                );
                eprintln!("Penny uninstall helper: {error}");
                std::process::exit(1);
            }
        }
    }
    let args = parse_args(&raw);
    if args.help {
        print_usage();
        return;
    }
    if args.version {
        println!("Penny installer {}", env!("CARGO_PKG_VERSION"));
        return;
    }
    let platform = match platform_key() {
        Ok(platform) => platform,
        Err(error) => {
            penny_launcher::app::report_error(&error);
            std::process::exit(1);
        }
    };
    // Uninstall is checked before the launcher-name branch: UninstallString runs the launcher (or
    // installer) with --uninstall and must uninstall, not start Penny.
    if args.uninstall {
        std::process::exit(run_uninstall(&args, &platform));
    }
    let name = current_file_name();
    if is_launcher_name(&name)
        && !args.install
        && !args.silent
        && !args.force_run
        && !args.repair
    {
        penny_launcher::app::run(args.install_dir);
        return;
    }
    let root = args
        .install_dir
        .clone()
        .unwrap_or_else(|| default_install_root(&platform));
    // The windowed wizard edits the folder and reports preflight/network errors inside its own
    // feedback screen. Console and silent runs keep the strict preflight before doing any work.
    if args.silent || args.console {
        if let Err(error) = penny_launcher::install::validate_install_root(&root, &platform) {
            penny_launcher::app::report_error(&error);
            std::process::exit(1);
        }
        if let Err(error) = fs::create_dir_all(&root) {
            penny_launcher::app::report_error(&format!("Cannot create {}: {error}", root.display()));
            std::process::exit(1);
        }
    }
    let code = if args.silent {
        run_silent(&root, &platform, &args, true)
    } else if args.console {
        run_silent(&root, &platform, &args, false)
    } else {
        install_gui(&root, &platform, &args)
    };
    std::process::exit(code);
}

/// Re-export for the GUI: installs shortcuts for an existing root (used after in-wizard install).
pub fn refresh_shortcuts(root: &Path, platform: &str, version: &str, size: u64) -> Result<(), String> {
    let launcher = root.join(launcher_file_name(platform));
    if platform.starts_with("win32") {
        install_windows_shortcuts(root, &launcher, version, size)
    } else {
        install_linux_shortcuts(root, &launcher, version)
    }
}

/// Keeps manifest verification exposed to the binary for diagnostics.
pub fn latest_manifest_version() -> Result<String, String> {
    Ok(fetch_latest_manifest(REPO, RELEASE_PUBLIC_KEY_B64)?.version)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_uninstall_and_silent_flags() {
        let args = parse_args(&[
            "--uninstall".into(),
            "--delete-data".into(),
            "--silent".into(),
            "--yes".into(),
        ]);
        assert!(args.uninstall && args.delete_data && args.silent && args.assume_yes);
    }

    #[test]
    fn uninstall_flag_is_not_a_launcher_invocation() {
        let args = parse_args(&["--uninstall".into()]);
        assert!(args.uninstall);
        assert!(!args.install);
    }

    #[test]
    fn parses_windows_silent_dir_and_console_flags() {
        let args = parse_args(&[
            "/S".into(),
            "/D=C:\\Users\\Me\\Penny Test".into(),
            "--no-launch".into(),
            "--console".into(),
        ]);
        assert!(args.silent);
        assert!(args.console);
        assert!(!args.launch);
        assert_eq!(
            args.install_dir.as_deref(),
            Some(Path::new("C:\\Users\\Me\\Penny Test"))
        );
        assert!(parse_args(&["/?".into()]).help);
        assert!(parse_args(&["--version".into()]).version);
    }
}
