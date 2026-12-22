//! Optional native egui wizard (`cargo build --features gui`). The release installer works without
//! a window manager and keeps a console `/S` path; this module adds the guided installer window.
use crate::manifest::RELEASE_PUBLIC_KEY_B64;

#[derive(Default)]
struct WizardApp {
    progress: f32,
    status: String,
    can_install: bool,
}

impl eframe::App for WizardApp {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        egui::CentralPanel::default().show(ctx, |ui| {
            ui.heading("Penny");
            ui.label("Thin installer: downloads only the components this computer needs.");
            ui.label("The manifest is verified with the release key before anything is installed.");
            if !self.can_install {
                self.status = "Ready to install".into();
                self.can_install = true;
            }
            ui.add(egui::ProgressBar::new(self.progress).show_percentage());
            ui.label(&self.status);
            if ui.button("Install").clicked() {
                self.status = format!(
                    "Preparing components (release key {}…)",
                    &RELEASE_PUBLIC_KEY_B64[..8]
                );
            }
            ui.small("Your Penny data stays in the existing data folder.");
        });
    }
}

pub fn run_wizard() -> Result<(), String> {
    let options = eframe::NativeOptions::default();
    eframe::run_native(
        "Penny installer",
        options,
        Box::new(|_cc| Ok(Box::new(WizardApp::default()) as Box<dyn eframe::App>)),
    )
    .map_err(|error| error.to_string())
}
