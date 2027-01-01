use std::env;
use std::fs;
use std::path::PathBuf;
use std::process::Command;

fn run(tool: &str, args: &[&str]) -> bool {
    Command::new(tool)
        .args(args)
        .status()
        .map(|status| status.success())
        .unwrap_or(false)
}

fn main() {
    println!("cargo:rerun-if-changed=assets/icon.ico");
    println!("cargo:rerun-if-changed=assets/icon-x64-coff.obj");
    if env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        return;
    }
    let manifest = PathBuf::from(env::var("CARGO_MANIFEST_DIR").expect("manifest dir"));
    let icon = manifest.join("assets").join("icon.ico");
    if !icon.is_file() {
        return;
    }
    let out = PathBuf::from(env::var("OUT_DIR").expect("OUT_DIR"));
    let rc = out.join("penny-icon.rc");
    let ico_path = icon.to_string_lossy().replace('\\', "/");
    if fs::write(&rc, format!("1 ICON \"{ico_path}\"\n")).is_err() {
        return;
    }
    let obj = out.join("penny-icon.obj");
    let rc_s = rc.to_string_lossy().to_string();
    let obj_s = obj.to_string_lossy().to_string();
    let mut built = false;
    for tool in ["x86_64-w64-mingw32-windres", "windres"] {
        let _ = fs::remove_file(&obj);
        if run(tool, &["-O", "coff", "-o", &obj_s, &rc_s]) && obj.is_file() {
            built = true;
            break;
        }
    }
    if !built {
        for tool in ["rc.exe", "rc"] {
            let _ = fs::remove_file(&obj);
            if run(tool, &["/nologo", "/fo", &obj_s, &rc_s]) && obj.is_file() {
                built = true;
                break;
            }
        }
    }
    let mut link_obj = obj;
    if !built {
        let prebuilt = manifest.join("assets").join("icon-x64-coff.obj");
        if prebuilt.is_file() {
            link_obj = prebuilt;
            built = true;
        }
    }
    if built {
        println!("cargo:rustc-link-arg-bins={}", link_obj.display());
    }
}
