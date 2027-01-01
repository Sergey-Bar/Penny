//! Native installer wizard: Win32 common controls on Windows and GTK4 on Linux.
//! install location, disk/size preflight, progress by phase/bytes/speed/ETA, safe cancel, success
//! with "Run Penny" and the notice that the installer can be deleted, and actionable errors.
//! Hebrew is right-to-left; the four UI locales share one key schema.
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{channel, Receiver, Sender};
use std::sync::Arc;
#[cfg(target_os = "linux")]
use std::time::Duration;
use std::time::Instant;

use crate::install::{InstallOptions, InstallResult, Progress};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Locale {
    He,
    En,
    Ru,
    Fr,
}

fn detect_locale() -> Locale {
    let raw = std::env::var("PENNY_LOCALE")
        .or_else(|_| std::env::var("LANG"))
        .or_else(|_| std::env::var("LC_ALL"))
        .unwrap_or_default()
        .to_lowercase();
    if raw.starts_with("he") || raw.starts_with("iw") {
        Locale::He
    } else if raw.starts_with("ru") {
        Locale::Ru
    } else if raw.starts_with("fr") {
        Locale::Fr
    } else {
        Locale::En
    }
}

/// Same key schema for he/en/ru/fr; `t` falls back to English for a missing key.
fn t(locale: Locale, key: &str) -> &'static str {
    let table: &[(&str, &str, &str, &str, &str)] = &[
        ("title", "התקנת Penny", "Install Penny", "Установка Penny", "Installer Penny"),
        ("subtitle", "מתקין דק: מוריד רק את הרכיבים שהמחשב שלכם צריך.", "Thin installer: downloads only the components this computer needs.", "Тонкий установщик: загружает только нужные компоненты.", "Installateur léger : télécharge uniquement les composants nécessaires."),
        ("manifestNote", "המניפסט מאומת בחתימת המפתח של ההפצה לפני התקנה.", "The manifest is verified with the release key before anything is installed.", "Манифест проверяется ключом выпуска до установки.", "Le manifeste est vérifié avec la clé de version avant toute installation."),
        ("location", "מיקום התקנה", "Install location", "Папка установки", "Dossier d’installation"),
        ("dataNote", "הנתונים שלכם נשארים בתיקיית הנתונים הקיימת ואינם נמחקים.", "Your Penny data stays in the existing data folder and is never deleted.", "Ваши данные остаются в существующей папке и не удаляются.", "Vos données restent dans le dossier existant et ne sont jamais supprimées."),
        ("unsignedNote", "המתקין אינו חתום (ללא Authenticode), ולכן Windows עשוי להציג אזהרה.", "This installer is unsigned (no Authenticode), so Windows may warn.", "Установщик не подписан (без Authenticode), поэтому Windows может предупредить.", "Cet installateur n’est pas signé (sans Authenticode), Windows peut donc avertir."),
        ("latestNote", "ההתקנה תמיד מורידה את הגרסה האחרונה שפורסמה. אפשר למחוק את קובץ המתקין אחרי ההתקנה; Penny מתעדכנת מעצמה.", "The installer always installs the latest published version. You can delete this installer file after installing; Penny updates itself.", "Установщик всегда ставит последнюю опубликованную версию. После установки файл можно удалить; Penny обновляется сама.", "L’installateur installe toujours la dernière version publiée. Vous pouvez supprimer ce fichier après l’installation ; Penny se met à jour seule."),
        ("install", "התקנה", "Install", "Установить", "Installer"),
        ("installing", "מתקין…", "Installing…", "Установка…", "Installation…"),
        ("cancel", "ביטול", "Cancel", "Отмена", "Annuler"),
        ("cancelling", "מבטל…", "Cancelling…", "Отмена…", "Annulation…"),
        ("phaseChecking", "בודק את הגרסה האחרונה", "Checking the latest release", "Проверка последнего выпуска", "Vérification de la dernière version"),
        ("phaseDownloading", "מוריד", "Downloading", "Загрузка", "Téléchargement"),
        ("phaseVerifying", "מאמת", "Verifying", "Проверка", "Vérification"),
        ("phaseExtracting", "מחלץ", "Extracting", "Распаковка", "Extraction"),
        ("speed", "מהירות", "Speed", "Скорость", "Vitesse"),
        ("eta", "זמן משוער", "ETA", "Осталось", "Temps restant"),
        ("doneTitle", "Penny {version} מותקנת", "Penny {version} is installed", "Penny {version} установлена", "Penny {version} est installée"),
        ("doneDelete", "אפשר למחוק את קובץ המתקין עכשיו.", "You can delete this installer file now.", "Теперь файл установщика можно удалить.", "Vous pouvez maintenant supprimer ce fichier d’installation."),
        ("runNow", "הפעל את Penny", "Run Penny", "Запустить Penny", "Lancer Penny"),
        ("finish", "סיום", "Finish", "Готово", "Terminer"),
        ("upToDate", "Penny {version} כבר מותקנת ותקינה.", "Penny {version} is already installed and verified.", "Penny {version} уже установлена и проверена.", "Penny {version} est déjà installée et vérifiée."),
        ("keptNewerTitle", "מותקנת גרסה חדשה יותר", "A newer version is installed", "Установлена более новая версия", "Une version plus récente est installée"),
        ("keptNewerBody", "מותקנת גרסה {installed}, וה-release האחרון הוא {latest}. לא מבצעים שנמוך אוטומטי.", "Installed version is {installed}, and the latest release is {latest}. Penny does not downgrade automatically.", "Установлена версия {installed}, а последний выпуск — {latest}. Автоматическое понижение не выполняется.", "La version installée est {installed} et la dernière version est {latest}. Aucune rétrogradation automatique."),
        ("keepCurrent", "השאר את הקיימת", "Keep installed version", "Оставить установленную", "Garder la version installée"),
        ("installLatestAnyway", "התקן את {latest} בכל זאת", "Install {latest} anyway", "Всё равно установить {latest}", "Installer {latest} quand même"),
        ("errorTitle", "ההתקנה נכשלה", "Installation failed", "Установка не удалась", "Échec de l’installation"),
        ("retry", "ניסיון נוסף", "Retry", "Повторить", "Réessayer"),
        ("close", "סגירה", "Close", "Закрыть", "Fermer"),
        ("errorNotFound", "לא נמצא פרסום זמין של Penny להורדה. נסו שוב מאוחר יותר.", "No published Penny release is available yet. Try again later.", "Опубликованный выпуск Penny пока недоступен. Повторите попытку позже.", "Aucune version publiée de Penny n’est disponible pour le moment. Réessayez plus tard."),
        ("errorNetwork", "בדקו את החיבור לאינטרנט ונסו שוב. לא שונו קבצים קיימים.", "Check your internet connection and try again. Existing files were not changed.", "Проверьте подключение к интернету и повторите. Существующие файлы не изменены.", "Vérifiez votre connexion Internet et réessayez. Les fichiers existants n’ont pas été modifiés."),
        ("errorSpace", "אין מספיק מקום פנוי בדיסק. פנו מקום ונסו שוב.", "Not enough free disk space. Free some space and try again.", "Недостаточно свободного места. Освободите место и повторите.", "Espace disque insuffisant. Libérez de l’espace et réessayez."),
        ("errorGeneric", "אפשר לנסות שוב או לסגור. הגרסה המותקנת נשארה ללא שינוי.", "You can retry or close. The installed version was left unchanged.", "Можно повторить или закрыть. Установленная версия не изменена.", "Vous pouvez réessayer ou fermer. La version installée n’a pas été modifiée."),
        ("bytes", "", "", "", ""),
    ];
    for (k, he, en, ru, fr) in table {
        if *k == key {
            return match locale {
                Locale::He => he,
                Locale::En => en,
                Locale::Ru => ru,
                Locale::Fr => fr,
            };
        }
    }
    ""
}

fn fill(template: &str, vars: &[(&str, &str)]) -> String {
    let mut out = template.to_string();
    for (name, value) in vars {
        out = out.replace(&format!("{{{name}}}"), value);
    }
    out
}

enum WorkerEvent {
    Progress(Progress),
    Done(Result<InstallResult, String>),
}

enum Stage {
    Welcome,
    Running,
    Done(InstallResult),
    Error(String),
    Cancelled,
}

struct WizardApp {
    locale: Locale,
    root: PathBuf,
    platform: String,
    opts: InstallOptions,
    stage: Stage,
    progress: Progress,
    cancel: Arc<AtomicBool>,
    rx: Option<Receiver<WorkerEvent>>,
    tx: Option<Sender<WorkerEvent>>,
    speed_bps: f64,
    last_bytes: u64,
    last_bytes_at: Instant,
}

impl WizardApp {
    fn new(root: PathBuf, platform: String, opts: InstallOptions) -> Self {
        Self {
            locale: detect_locale(),
            root,
            platform,
            opts,
            stage: Stage::Welcome,
            progress: Progress {
                phase: "checking",
                component: String::new(),
                current: 0,
                total: 0,
                message: String::new(),
            },
            cancel: Arc::new(AtomicBool::new(false)),
            rx: None,
            tx: None,
            speed_bps: 0.0,
            last_bytes: 0,
            last_bytes_at: Instant::now(),
        }
    }

    fn start(&mut self) {
        let (tx, rx) = channel();
        self.tx = Some(tx.clone());
        self.rx = Some(rx);
        self.cancel.store(false, Ordering::SeqCst);
        self.speed_bps = 0.0;
        self.last_bytes = 0;
        self.last_bytes_at = Instant::now();
        self.stage = Stage::Running;
        self.progress.phase = "checking".into();
        let root = self.root.clone();
        let platform = self.platform.clone();
        let opts = self.opts.clone();
        let cancel = self.cancel.clone();
        std::thread::spawn(move || {
            let result = crate::install::run_install(
                &root,
                &platform,
                &opts,
                &|progress| {
                    let _ = tx.send(WorkerEvent::Progress(progress));
                },
                &cancel,
            );
            let _ = tx.send(WorkerEvent::Done(result));
        });
    }

    fn pump(&mut self) {
        loop {
            let event = {
                let Some(rx) = &self.rx else { return };
                match rx.try_recv() {
                    Ok(event) => event,
                    Err(_) => break,
                }
            };
            match event {
                WorkerEvent::Progress(progress) => {
                    let now = Instant::now();
                    if progress.current >= self.last_bytes {
                        let dt = now.duration_since(self.last_bytes_at).as_secs_f64();
                        if dt >= 0.4 {
                            self.speed_bps =
                                (progress.current - self.last_bytes) as f64 / dt.max(0.001);
                            self.last_bytes = progress.current;
                            self.last_bytes_at = now;
                        }
                    }
                    self.progress = progress;
                }
                WorkerEvent::Done(Ok(result)) => {
                    self.rx = None;
                    self.stage = match result {
                        InstallResult::Cancelled => Stage::Cancelled,
                        other => Stage::Done(other),
                    };
                }
                WorkerEvent::Done(Err(error)) => {
                    self.rx = None;
                    self.stage = Stage::Error(error);
                }
            }
        }
    }

    fn human_bytes(value: u64) -> String {
        let mb = value as f64 / (1024.0 * 1024.0);
        if mb >= 1024.0 {
            format!("{:.2} GB", mb / 1024.0)
        } else if mb >= 1.0 {
            format!("{:.0} MB", mb)
        } else {
            format!("{:.0} KB", value as f64 / 1024.0)
        }
    }

    fn launch(&self, launcher: &PathBuf) {
        let _ = std::process::Command::new(launcher)
            .current_dir(&self.root)
            .spawn();
    }

    fn phase_label(&self) -> &'static str {
        match self.progress.phase {
            "checking" => t(self.locale, "phaseChecking"),
            "downloading" => t(self.locale, "phaseDownloading"),
            "verifying" => t(self.locale, "phaseVerifying"),
            "extracting" => t(self.locale, "phaseExtracting"),
            _ => t(self.locale, "installing"),
        }
    }

    fn is_running(&self) -> bool {
        matches!(self.stage, Stage::Running)
    }

    fn detail_text(&self) -> String {
        if !self.is_running() {
            return String::new();
        }
        let mut text = if self.progress.total == 0 || self.progress.phase == "checking" {
            format!("{}…", self.phase_label())
        } else {
            let percent = (self.progress.fraction() * 100.0).round() as u32;
            format!(
                "{} — {} / {} ({}%)",
                self.phase_label(),
                Self::human_bytes(self.progress.current),
                Self::human_bytes(self.progress.total),
                percent
            )
        };
        if self.speed_bps > 1.0 && self.progress.total > self.progress.current {
            let eta = (self.progress.total - self.progress.current) as f64 / self.speed_bps;
            text.push_str(&format!(
                "\n{}: {}/s · {}: {}s",
                t(self.locale, "speed"),
                Self::human_bytes(self.speed_bps as u64),
                t(self.locale, "eta"),
                eta.round().max(0.0) as u64
            ));
        }
        if self.cancel.load(Ordering::SeqCst) {
            text.push('\n');
            text.push_str(t(self.locale, "cancelling"));
        }
        text
    }

    fn progress_permille(&self) -> usize {
        (self.progress.fraction().clamp(0.0, 1.0) as f64 * 1000.0).round() as usize
    }

    fn error_hint(&self, error: &str) -> &'static str {
        if error.contains("HTTP 404") {
            t(self.locale, "errorNotFound")
        } else if error.contains("disk space") || error.contains("free disk") {
            t(self.locale, "errorSpace")
        } else if error.contains("download")
            || error.contains("HTTP")
            || error.contains("connect")
            || error.contains("network")
        {
            t(self.locale, "errorNetwork")
        } else {
            t(self.locale, "errorGeneric")
        }
    }

    fn welcome_body(&self) -> String {
        format!(
            "{}\n{}\n\n{}:\n{}\n\n{}\n{}\n{}",
            t(self.locale, "subtitle"),
            t(self.locale, "manifestNote"),
            t(self.locale, "location"),
            self.root.display(),
            t(self.locale, "dataNote"),
            t(self.locale, "latestNote"),
            t(self.locale, "unsignedNote"),
        )
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum UiStage {
    Welcome,
    Running,
    Done,
    KeptNewer,
    Error,
    Cancelled,
}

impl WizardApp {
    fn ui_stage(&self) -> UiStage {
        match &self.stage {
            Stage::Welcome => UiStage::Welcome,
            Stage::Running => UiStage::Running,
            Stage::Done(InstallResult::KeptNewer { .. }) => UiStage::KeptNewer,
            Stage::Done(InstallResult::Cancelled) | Stage::Cancelled => UiStage::Cancelled,
            Stage::Done(_) => UiStage::Done,
            Stage::Error(_) => UiStage::Error,
        }
    }

    fn body_text(&self) -> String {
        match &self.stage {
            Stage::Welcome => self.welcome_body(),
            Stage::Running => format!("{}…\n{}", self.phase_label(), t(self.locale, "subtitle")),
            Stage::Done(InstallResult::Installed { version, .. }) => format!(
                "{}\n{}",
                fill(t(self.locale, "doneTitle"), &[("version", version)]),
                t(self.locale, "doneDelete")
            ),
            Stage::Done(InstallResult::UpToDate { version, .. }) => format!(
                "{}\n{}",
                fill(t(self.locale, "upToDate"), &[("version", version)]),
                t(self.locale, "doneDelete")
            ),
            Stage::Done(InstallResult::KeptNewer { installed, latest }) => format!(
                "{}\n{}",
                t(self.locale, "keptNewerTitle"),
                fill(
                    t(self.locale, "keptNewerBody"),
                    &[("installed", installed), ("latest", latest)]
                )
            ),
            Stage::Done(InstallResult::Cancelled) | Stage::Cancelled => {
                t(self.locale, "errorGeneric").to_string()
            }
            Stage::Error(error) => format!("{}\n{error}", self.error_hint(error)),
        }
    }

    fn primary_label(&self) -> Option<String> {
        match &self.stage {
            Stage::Welcome => Some(t(self.locale, "install").to_string()),
            Stage::Running => None,
            Stage::Done(InstallResult::Installed { .. } | InstallResult::UpToDate { .. }) => {
                Some(t(self.locale, "finish").to_string())
            }
            Stage::Done(InstallResult::KeptNewer { latest, .. }) => Some(fill(
                t(self.locale, "installLatestAnyway"),
                &[("latest", latest)],
            )),
            Stage::Done(InstallResult::Cancelled) | Stage::Cancelled => {
                Some(t(self.locale, "close").to_string())
            }
            Stage::Error(_) => Some(t(self.locale, "retry").to_string()),
        }
    }

    fn secondary_label(&self) -> Option<String> {
        match &self.stage {
            Stage::Welcome => None,
            Stage::Running => Some(t(self.locale, "cancel").to_string()),
            Stage::Done(InstallResult::Installed { .. } | InstallResult::UpToDate { .. }) => None,
            Stage::Done(InstallResult::KeptNewer { .. }) => {
                Some(t(self.locale, "keepCurrent").to_string())
            }
            Stage::Done(InstallResult::Cancelled) | Stage::Cancelled => None,
            Stage::Error(_) => Some(t(self.locale, "close").to_string()),
        }
    }

    fn primary_enabled(&self) -> bool {
        !self.is_running()
    }

    fn run_available(&self) -> bool {
        self.opts.launch
            && matches!(
                self.stage,
                Stage::Done(InstallResult::Installed { .. } | InstallResult::UpToDate { .. })
            )
    }

    fn primary_action(&mut self, run_checked: bool) -> bool {
        match &self.stage {
            Stage::Welcome => {
                self.start();
                false
            }
            Stage::Done(InstallResult::Installed { launcher, .. })
            | Stage::Done(InstallResult::UpToDate { launcher, .. }) => {
                if self.opts.launch && run_checked {
                    let launcher = launcher.clone();
                    self.launch(&launcher);
                }
                true
            }
            Stage::Done(InstallResult::KeptNewer { .. }) => {
                self.opts.downgrade = true;
                self.start();
                false
            }
            Stage::Error(_) => {
                self.start();
                false
            }
            Stage::Done(InstallResult::Cancelled) | Stage::Cancelled => true,
            Stage::Running => false,
        }
    }

    fn secondary_action(&mut self) -> bool {
        match &self.stage {
            Stage::Running => {
                self.cancel.store(true, Ordering::SeqCst);
                false
            }
            Stage::Done(InstallResult::Cancelled) | Stage::Cancelled => true,
            Stage::Error(_) => true,
            Stage::Done(InstallResult::KeptNewer { .. }) => true,
            _ => false,
        }
    }
}

#[cfg(windows)]
mod win {
    use super::*;
    use std::cell::RefCell;
    use std::ffi::c_void;
    use std::ptr::{null, null_mut};
    use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
    use windows_sys::Win32::Graphics::Gdi::{
        CreateFontW, CreateSolidBrush, DeleteObject, UpdateWindow, CLIP_DEFAULT_PRECIS,
        DEFAULT_CHARSET, DEFAULT_PITCH, DEFAULT_QUALITY, FF_DONTCARE, OUT_DEFAULT_PRECIS,
    };
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetDlgItem, GetMessageW,
        GetWindowTextLengthW, GetWindowTextW, LoadCursorW, LoadIconW, PostQuitMessage,
        RegisterClassExW, SendMessageW, SetForegroundWindow, SetTimer, SetWindowTextW, ShowWindow,
        TranslateMessage, MSG, SW_HIDE, SW_SHOW, WNDCLASSEXW, WS_BORDER, WS_CAPTION, WS_CHILD,
        WS_EX_LAYOUTRTL, WS_MINIMIZEBOX, WS_OVERLAPPED, WS_SYSMENU, WS_TABSTOP, WS_VISIBLE,
        WM_SETICON, IDC_ARROW, IDI_APPLICATION,
    };

    const ID_TITLE: i32 = 100;
    const ID_BODY: i32 = 101;
    const ID_LOCATION_LABEL: i32 = 102;
    const ID_LOCATION: i32 = 103;
    const ID_PROGRESS: i32 = 104;
    const ID_DETAIL: i32 = 105;
    const ID_PRIMARY: i32 = 106;
    const ID_SECONDARY: i32 = 107;
    const ID_RUN: i32 = 108;
    const ID_ICON: i32 = 109;

    const WM_COMMAND: u32 = 0x0111;
    const WM_CLOSE: u32 = 0x0010;
    const WM_DESTROY: u32 = 0x0002;
    const WM_TIMER: u32 = 0x0113;
    const WM_SETFONT: u32 = 0x0030;
    const BM_GETCHECK: u32 = 0x00F0;
    const BM_SETCHECK: u32 = 0x00F1;
    const BST_CHECKED: usize = 1;
    const PBM_SETRANGE32: u32 = 0x0406;
    const PBM_SETPOS: u32 = 0x0402;
    const PBM_SETMARQUEE: u32 = 0x040A;
    const PBS_MARQUEE: u32 = 0x0008;
    const SS_ICON: u32 = 0x0003;
    const STM_SETICON: u32 = 0x0170;
    const BS_PUSHBUTTON: u32 = 0x0000;
    const BS_AUTOCHECKBOX: u32 = 0x0003;
    const ES_AUTOHSCROLL: u32 = 0x0080;
    const SS_LEFT: u32 = 0x0000;
    const BN_CLICKED: u16 = 0;
    const TIMER_ID: usize = 1;

    thread_local! {
        static STATE: RefCell<Option<WinState>> = RefCell::new(None);
    }

    struct WinState {
        app: WizardApp,
        hwnd: HWND,
        title_font: *mut c_void,
        body_font: *mut c_void,
        close_requested: bool,
    }

    fn wide(text: &str) -> Vec<u16> {
        text.encode_utf16().chain(std::iter::once(0)).collect()
    }

    unsafe fn control(
        parent: HWND,
        class: &str,
        text: &str,
        style: u32,
        ex_style: u32,
        x: i32,
        y: i32,
        w: i32,
        h: i32,
        id: i32,
    ) -> HWND {
        let class = wide(class);
        let text = wide(text);
        let instance = GetModuleHandleW(null());
        CreateWindowExW(
            ex_style,
            class.as_ptr(),
            text.as_ptr(),
            style | WS_CHILD | WS_VISIBLE,
            x,
            y,
            w,
            h,
            parent,
            id as usize as *mut c_void,
            instance,
            null(),
        )
    }

    unsafe fn apply_font(hwnd: HWND, id: i32, font: *mut c_void) {
        let child = GetDlgItem(hwnd, id);
        if !child.is_null() {
            SendMessageW(child, WM_SETFONT, font as usize as WPARAM, 1);
        }
    }

    unsafe fn set_text(hwnd: HWND, id: i32, text: &str) {
        let child = GetDlgItem(hwnd, id);
        if !child.is_null() {
            let text = wide(text);
            SetWindowTextW(child, text.as_ptr());
        }
    }

    unsafe fn set_visible(hwnd: HWND, id: i32, visible: bool) {
        let child = GetDlgItem(hwnd, id);
        if !child.is_null() {
            ShowWindow(child, if visible { SW_SHOW } else { SW_HIDE });
        }
    }

    unsafe fn set_enabled(hwnd: HWND, id: i32, enabled: bool) {
        let child = GetDlgItem(hwnd, id);
        if !child.is_null() {
            SendMessageW(child, 0x000A, usize::from(enabled), 0);
        }
    }

    unsafe fn read_text(hwnd: HWND, id: i32) -> String {
        let child = GetDlgItem(hwnd, id);
        if child.is_null() {
            return String::new();
        }
        let len = GetWindowTextLengthW(child).max(0) as usize;
        let mut buffer = vec![0u16; len + 1];
        let copied = GetWindowTextW(child, buffer.as_mut_ptr(), buffer.len() as i32).max(0) as usize;
        String::from_utf16_lossy(&buffer[..copied.min(len)])
    }

    impl WinState {
        fn refresh(&mut self) {
            let app = &self.app;
            unsafe {
                set_text(self.hwnd, ID_TITLE, t(app.locale, "title"));
                set_text(self.hwnd, ID_BODY, &app.body_text());
                set_text(
                    self.hwnd,
                    ID_LOCATION_LABEL,
                    &format!("{}:", t(app.locale, "location")),
                );
                set_text(self.hwnd, ID_DETAIL, &app.detail_text());
                let welcome = app.ui_stage() == UiStage::Welcome;
                set_visible(self.hwnd, ID_LOCATION_LABEL, welcome);
                set_visible(self.hwnd, ID_LOCATION, welcome);
                set_enabled(self.hwnd, ID_LOCATION, welcome);
                set_visible(self.hwnd, ID_PROGRESS, app.is_running());
                set_enabled(self.hwnd, ID_PROGRESS, app.is_running());
                if app.is_running() {
                    let progress = GetDlgItem(self.hwnd, ID_PROGRESS);
                    SendMessageW(progress, PBM_SETRANGE32, 0, 1000);
                    let indeterminate =
                        app.progress.total == 0 || app.progress.phase == "checking";
                    SendMessageW(progress, PBM_SETMARQUEE, usize::from(indeterminate), 30);
                    if !indeterminate {
                        SendMessageW(progress, PBM_SETPOS, app.progress_permille(), 0);
                    }
                }
                if let Some(label) = app.primary_label() {
                    set_text(self.hwnd, ID_PRIMARY, &label);
                    set_visible(self.hwnd, ID_PRIMARY, true);
                    set_enabled(self.hwnd, ID_PRIMARY, app.primary_enabled());
                } else {
                    set_visible(self.hwnd, ID_PRIMARY, false);
                }
                if let Some(label) = app.secondary_label() {
                    set_text(self.hwnd, ID_SECONDARY, &label);
                    set_visible(self.hwnd, ID_SECONDARY, true);
                    let cancelling = app.cancel.load(Ordering::SeqCst);
                    set_enabled(self.hwnd, ID_SECONDARY, !cancelling);
                } else {
                    set_visible(self.hwnd, ID_SECONDARY, false);
                }
                set_visible(self.hwnd, ID_RUN, app.run_available());
                if app.run_available() {
                    set_text(self.hwnd, ID_RUN, t(app.locale, "runNow"));
                    set_enabled(self.hwnd, ID_RUN, true);
                }
            }
        }

        fn tick(&mut self) {
            self.app.pump();
            self.refresh();
            if self.close_requested && !self.app.is_running() {
                unsafe {
                    DestroyWindow(self.hwnd);
                }
            }
        }

        fn command(&mut self, id: i32) {
            match id {
                ID_PRIMARY => {
                    let run_checked = unsafe {
                        let checkbox = GetDlgItem(self.hwnd, ID_RUN);
                        checkbox.is_null()
                            || SendMessageW(checkbox, BM_GETCHECK, 0, 0)
                                == BST_CHECKED as LRESULT
                    };
                    if self.app.ui_stage() == UiStage::Welcome {
                        self.prepare_location();
                    }
                    let close = self.app.primary_action(run_checked);
                    if close {
                        unsafe {
                            DestroyWindow(self.hwnd);
                        }
                    } else {
                        self.refresh();
                    }
                }
                ID_SECONDARY => {
                    if self.app.secondary_action() {
                        unsafe {
                            DestroyWindow(self.hwnd);
                        }
                    } else {
                        self.refresh();
                    }
                }
                _ => {}
            }
        }

        fn prepare_location(&mut self) {
            let text = unsafe { read_text(self.hwnd, ID_LOCATION) };
            let trimmed = text.trim();
            if !trimmed.is_empty() {
                self.app.root = PathBuf::from(trimmed);
            }
        }

        fn close(&mut self) {
            if self.app.is_running() {
                self.app.cancel.store(true, Ordering::SeqCst);
                self.close_requested = true;
                self.refresh();
            } else {
                unsafe {
                    DestroyWindow(self.hwnd);
                }
            }
        }
    }

    unsafe extern "system" fn wnd_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        match msg {
            WM_COMMAND => {
                let id = (wparam & 0xffff) as i32;
                let notification = ((wparam >> 16) & 0xffff) as u16;
                if notification == BN_CLICKED {
                    let result = STATE.with(|slot| {
                        if let Some(state) = slot.borrow_mut().as_mut() {
                            state.command(id);
                        }
                    });
                    let _ = result;
                }
                0
            }
            WM_TIMER => {
                STATE.with(|slot| {
                    if let Some(state) = slot.borrow_mut().as_mut() {
                        state.tick();
                    }
                });
                0
            }
            WM_CLOSE => {
                STATE.with(|slot| {
                    if let Some(state) = slot.borrow_mut().as_mut() {
                        state.close();
                    }
                });
                0
            }
            WM_DESTROY => {
                PostQuitMessage(0);
                0
            }
            _ => DefWindowProcW(hwnd, msg, wparam, lparam),
        }
    }

    pub fn run(root: PathBuf, platform: String, opts: InstallOptions) -> Result<(), String> {
        let locale = detect_locale();
        let rtl = locale == Locale::He;
        unsafe {
            let instance = GetModuleHandleW(null());
            let class_name = wide("PennyInstallerWindow");
            let cursor = LoadCursorW(null_mut(), IDC_ARROW);
            let app_icon = LoadIconW(instance, 1 as *const u16);
            let icon = if app_icon.is_null() {
                LoadIconW(null_mut(), IDI_APPLICATION)
            } else {
                app_icon
            };
            let window_class = WNDCLASSEXW {
                cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
                style: 0,
                lpfnWndProc: Some(wnd_proc),
                cbClsExtra: 0,
                cbWndExtra: 0,
                hInstance: instance,
                hIcon: icon,
                hCursor: cursor,
                hbrBackground: CreateSolidBrush(0x00f0f0f0) as *mut c_void,
                lpszMenuName: null(),
                lpszClassName: class_name.as_ptr(),
                hIconSm: icon,
            };
            let atom = RegisterClassExW(&window_class);
            if atom == 0 {
                return Err("could not register the installer window".into());
            }
            let title = wide(t(locale, "title"));
            let ex_style = if rtl { WS_EX_LAYOUTRTL } else { 0 };
            let hwnd = CreateWindowExW(
                ex_style,
                class_name.as_ptr(),
                title.as_ptr(),
                WS_OVERLAPPED | WS_CAPTION | WS_SYSMENU | WS_MINIMIZEBOX,
                120,
                120,
                680,
                560,
                null_mut(),
                null_mut(),
                instance,
                null(),
            );
            if hwnd.is_null() {
                return Err("could not create the installer window".into());
            }
            let title_font = CreateFontW(
                -18,
                0,
                0,
                0,
                700,
                0,
                0,
                0,
                DEFAULT_CHARSET as u32,
                OUT_DEFAULT_PRECIS as u32,
                CLIP_DEFAULT_PRECIS as u32,
                DEFAULT_QUALITY as u32,
                (DEFAULT_PITCH | FF_DONTCARE) as u32,
                wide("Segoe UI").as_ptr(),
            );
            let body_font = CreateFontW(
                -15,
                0,
                0,
                0,
                400,
                0,
                0,
                0,
                DEFAULT_CHARSET as u32,
                OUT_DEFAULT_PRECIS as u32,
                CLIP_DEFAULT_PRECIS as u32,
                DEFAULT_QUALITY as u32,
                (DEFAULT_PITCH | FF_DONTCARE) as u32,
                wide("Segoe UI").as_ptr(),
            );
            let icon_control = control(
                hwnd,
                "STATIC",
                "",
                SS_ICON,
                0,
                24,
                16,
                44,
                44,
                ID_ICON,
            );
            if !icon_control.is_null() {
                SendMessageW(icon_control, STM_SETICON, icon as usize as WPARAM, 0);
            }
            SendMessageW(hwnd, WM_SETICON, 0, icon as isize);
            SendMessageW(hwnd, WM_SETICON, 1, icon as isize);
            control(hwnd, "STATIC", "", SS_LEFT, 0, 78, 24, 576, 30, ID_TITLE);
            control(hwnd, "STATIC", "", SS_LEFT, 0, 24, 66, 620, 224, ID_BODY);
            control(hwnd, "STATIC", "", SS_LEFT, 0, 24, 300, 300, 20, ID_LOCATION_LABEL);
            control(
                hwnd,
                "EDIT",
                "",
                WS_BORDER | WS_TABSTOP | ES_AUTOHSCROLL,
                0,
                24,
                322,
                620,
                26,
                ID_LOCATION,
            );
            control(
                hwnd,
                "msctls_progress32",
                "",
                PBS_MARQUEE,
                0,
                24,
                362,
                620,
                22,
                ID_PROGRESS,
            );
            control(hwnd, "STATIC", "", SS_LEFT, 0, 24, 392, 620, 56, ID_DETAIL);
            control(
                hwnd,
                "BUTTON",
                "",
                BS_AUTOCHECKBOX | WS_TABSTOP,
                0,
                24,
                458,
                300,
                24,
                ID_RUN,
            );
            control(
                hwnd,
                "BUTTON",
                "",
                BS_PUSHBUTTON | WS_TABSTOP,
                0,
                374,
                458,
                120,
                32,
                ID_PRIMARY,
            );
            control(
                hwnd,
                "BUTTON",
                "",
                BS_PUSHBUTTON | WS_TABSTOP,
                0,
                504,
                490,
                140,
                32,
                ID_SECONDARY,
            );
            for id in [
                ID_TITLE,
                ID_BODY,
                ID_LOCATION_LABEL,
                ID_LOCATION,
                ID_PROGRESS,
                ID_DETAIL,
                ID_RUN,
                ID_PRIMARY,
                ID_SECONDARY,
            ] {
                let font = if id == ID_TITLE { title_font } else { body_font };
                apply_font(hwnd, id, font);
            }
            let run_box = GetDlgItem(hwnd, ID_RUN);
            SendMessageW(run_box, BM_SETCHECK, BST_CHECKED, 0);
            let app = WizardApp::new(root, platform, opts);
            let location = wide(&app.root.display().to_string());
            SetWindowTextW(GetDlgItem(hwnd, ID_LOCATION), location.as_ptr());
            let mut state = WinState {
                app,
                hwnd,
                title_font,
                body_font,
                close_requested: false,
            };
            state.refresh();
            state.app.pump();
            state.refresh();
            STATE.with(|slot| *slot.borrow_mut() = Some(state));
            SetTimer(hwnd, TIMER_ID, 100, None);
            ShowWindow(hwnd, SW_SHOW);
            UpdateWindow(hwnd);
            SetForegroundWindow(hwnd);
            let mut message: MSG = std::mem::zeroed();
            while GetMessageW(&mut message, null_mut(), 0, 0) > 0 {
                TranslateMessage(&message);
                DispatchMessageW(&message);
            }
            STATE.with(|slot| {
                if let Some(state) = slot.borrow_mut().take() {
                    if !state.title_font.is_null() {
                        DeleteObject(state.title_font as _);
                    }
                    if !state.body_font.is_null() {
                        DeleteObject(state.body_font as _);
                    }
                }
            });
        }
        Ok(())
    }
}

#[cfg(target_os = "linux")]
mod linux_ui {
    use super::*;
    use std::cell::RefCell;
    use std::rc::Rc;
    use gtk::prelude::*;

    pub fn run(root: PathBuf, platform: String, opts: InstallOptions) -> Result<(), String> {
        let application = gtk::Application::builder()
            .application_id("org.penny.installer")
            .build();
        application.connect_activate(move |app| {
            let app_state = Rc::new(RefCell::new(WizardApp::new(
                root.clone(),
                platform.clone(),
                opts.clone(),
            )));
            let locale = detect_locale();
            let window = gtk::ApplicationWindow::builder()
                .application(app)
                .title(t(locale, "title"))
                .default_width(680)
                .default_height(560)
                .build();
            let container = gtk::Box::new(gtk::Orientation::Vertical, 10);
            container.set_margin_top(20);
            container.set_margin_bottom(20);
            container.set_margin_start(24);
            container.set_margin_end(24);
            if locale == Locale::He {
                container.set_direction(gtk::TextDirection::Rtl);
            }
            let title = gtk::Label::new(Some(t(locale, "title")));
            title.set_xalign(if locale == Locale::He { 1.0 } else { 0.0 });
            title.add_css_class("title-1");
            let body = gtk::Label::new(None);
            body.set_wrap(true);
            body.set_xalign(if locale == Locale::He { 1.0 } else { 0.0 });
            body.set_vexpand(true);
            body.set_valign(gtk::Align::Start);
            let location_label = gtk::Label::new(Some(&format!("{}:", t(locale, "location"))));
            location_label.set_xalign(if locale == Locale::He { 1.0 } else { 0.0 });
            let location = gtk::Entry::new();
            let progress = gtk::ProgressBar::new();
            progress.set_show_text(true);
            let detail = gtk::Label::new(None);
            detail.set_wrap(true);
            detail.set_xalign(if locale == Locale::He { 1.0 } else { 0.0 });
            let run_check = gtk::CheckButton::with_label(t(locale, "runNow"));
            run_check.set_active(true);
            let buttons = gtk::Box::new(gtk::Orientation::Horizontal, 10);
            buttons.set_halign(if locale == Locale::He {
                gtk::Align::Start
            } else {
                gtk::Align::End
            });
            let primary = gtk::Button::with_label(t(locale, "install"));
            let secondary = gtk::Button::with_label(t(locale, "cancel"));
            buttons.append(&primary);
            buttons.append(&secondary);
            container.append(&title);
            container.append(&body);
            container.append(&location_label);
            container.append(&location);
            container.append(&progress);
            container.append(&detail);
            container.append(&run_check);
            container.append(&buttons);
            window.set_child(Some(&container));
            {
                let app_state = app_state.borrow();
                location.set_text(&app_state.root.display().to_string());
            }

            let refresh: Rc<dyn Fn()> = {
                let app_state = app_state.clone();
                let body = body.clone();
                let location_label = location_label.clone();
                let location = location.clone();
                let progress = progress.clone();
                let detail = detail.clone();
                let run_check = run_check.clone();
                let primary = primary.clone();
                let secondary = secondary.clone();
                let window = window.clone();
                Rc::new(move || {
                    let app_state = app_state.borrow();
                    body.set_text(&app_state.body_text());
                    let welcome = app_state.ui_stage() == UiStage::Welcome;
                    location_label.set_visible(welcome);
                    location.set_visible(welcome);
                    location.set_sensitive(welcome);
                    progress.set_visible(app_state.is_running());
                    if app_state.is_running() && app_state.progress.total == 0 {
                        progress.pulse();
                    } else {
                        progress.set_fraction(app_state.progress.fraction().clamp(0.0, 1.0) as f64);
                    }
                    detail.set_text(&app_state.detail_text());
                    detail.set_visible(app_state.is_running());
                    match app_state.primary_label() {
                        Some(label) => {
                            primary.set_label(&label);
                            primary.set_visible(true);
                            primary.set_sensitive(app_state.primary_enabled());
                        }
                        None => primary.set_visible(false),
                    }
                    match app_state.secondary_label() {
                        Some(label) => {
                            secondary.set_label(&label);
                            secondary.set_visible(true);
                            secondary.set_sensitive(!app_state.cancel.load(Ordering::SeqCst));
                        }
                        None => secondary.set_visible(false),
                    }
                    run_check.set_visible(app_state.run_available());
                    if !app_state.is_running() && app_state.ui_stage() == UiStage::Welcome {
                        // keep the window open until the user acts
                    }
                    let _ = &window;
                })
            };
            refresh();

            {
                let app_state = app_state.clone();
                let location = location.clone();
                let refresh = refresh.clone();
                let run_check = run_check.clone();
                let window = window.clone();
                primary.connect_clicked(move |_| {
                    let mut state = app_state.borrow_mut();
                    let root_text = location.text().to_string();
                    if !root_text.trim().is_empty() {
                        state.root = PathBuf::from(root_text.trim());
                    }
                    let run_checked = run_check.is_active();
                    let close = state.primary_action(run_checked);
                    drop(state);
                    if close {
                        window.close();
                        return;
                    }
                    refresh();
                });
            }
            {
                let app_state = app_state.clone();
                let refresh = refresh.clone();
                let window = window.clone();
                secondary.connect_clicked(move |_| {
                    let close = app_state.borrow_mut().secondary_action();
                    if close {
                        window.close();
                    }
                    refresh();
                });
            }
            {
                let app_state = app_state.clone();
                let refresh = refresh.clone();
                gtk::glib::timeout_add_local(Duration::from_millis(100), move || {
                    app_state.borrow_mut().pump();
                    refresh();
                    gtk::glib::ControlFlow::Continue
                });
            }
            window.show();
        });
        application.run();
        Ok(())
    }
}

pub fn run_installer(
    root: PathBuf,
    platform: String,
    opts: InstallOptions,
) -> Result<(), String> {
    #[cfg(windows)]
    {
        win::run(root, platform, opts)
    }
    #[cfg(target_os = "linux")]
    {
        linux_ui::run(root, platform, opts)
    }
    #[cfg(not(any(windows, target_os = "linux")))]
    {
        let _ = (root, platform, opts);
        Err("This platform has no installer window; run the installer with --silent.".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_locale_defines_every_key() {
        let keys = [
            "title",
            "subtitle",
            "install",
            "cancel",
            "doneDelete",
            "runNow",
            "errorNetwork",
            "errorSpace",
        ];
        for locale in [Locale::He, Locale::En, Locale::Ru, Locale::Fr] {
            for key in keys {
                let value = t(locale, key);
                assert!(!value.is_empty(), "{locale:?} {key}");
                assert_ne!(value, key, "{locale:?} {key}");
            }
        }
    }

    #[test]
    fn formats_placeholders() {
        assert_eq!(
            fill(t(Locale::En, "doneTitle"), &[("version", "5.0.0")]),
            "Penny 5.0.0 is installed"
        );
    }
}
