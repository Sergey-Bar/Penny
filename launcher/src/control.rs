use serde::{Deserialize, Serialize};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

/// State reported by the Electron shell. `interactive/unlocked/updateEnabled` only gate automatic
/// update checks. `ready` and `migrationStarted` describe the startup lifecycle and decide when a
/// pending version is promoted or rolled back; they never depend on the lock screen.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct GateState {
    #[serde(rename = "appUrl")]
    pub app_url: Option<String>,
    pub locale: Option<String>,
    #[serde(default)]
    pub interactive: bool,
    #[serde(default)]
    pub unlocked: bool,
    #[serde(rename = "updateEnabled", default)]
    pub update_enabled: bool,
    pub version: Option<String>,
    #[serde(rename = "migrationStarted", default)]
    pub migration_started: bool,
    #[serde(default)]
    pub ready: bool,
    #[serde(rename = "runId", default)]
    pub run_id: Option<String>,
}

/// Lifecycle message from one shell launch, authenticated and labelled with the per-launch run ID.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LifecycleEvent {
    #[serde(rename = "runId")]
    pub run_id: String,
    pub phase: String,
    #[serde(default)]
    pub version: Option<String>,
}

pub const LIFECYCLE_PHASES: [&str; 5] =
    ["launching", "migrationStarted", "ready", "failed", "stopped"];

/// Applies a lifecycle phase idempotently. Stale run IDs from an earlier launch are ignored and
/// never promote or roll back the current candidate.
pub fn apply_lifecycle(
    gate: &mut GateState,
    expected_run_id: &str,
    event: &LifecycleEvent,
) -> Result<bool, String> {
    if event.run_id != expected_run_id {
        return Ok(false);
    }
    if !LIFECYCLE_PHASES.contains(&event.phase.as_str()) {
        return Err(format!("unknown lifecycle phase: {}", event.phase));
    }
    if let Some(version) = &event.version {
        gate.version = Some(version.clone());
    }
    match event.phase.as_str() {
        "launching" => {
            gate.migration_started = false;
            gate.ready = false;
        }
        "migrationStarted" => {
            gate.migration_started = true;
            gate.ready = false;
        }
        "ready" => {
            gate.migration_started = true;
            gate.ready = true;
        }
        "failed" | "stopped" => {
            gate.ready = false;
        }
        _ => {}
    }
    Ok(true)
}

pub fn gate_allows_check(gate: &GateState) -> bool {
    gate.interactive && gate.unlocked && gate.update_enabled
}

/// True only after the shell reported `/api/health/ready`, window load and the matching version.
pub fn shell_reports_ready(gate: &GateState, version: &str) -> bool {
    gate.ready && gate.version.as_deref() == Some(version)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateStatus {
    pub phase: String,
    pub version: Option<String>,
    pub available: Option<String>,
    pub progress: Option<f64>,
    pub error: Option<String>,
    #[serde(rename = "restartRequired")]
    pub restart_required: bool,
}

impl Default for UpdateStatus {
    fn default() -> Self {
        Self {
            phase: "idle".into(),
            version: None,
            available: None,
            progress: None,
            error: None,
            restart_required: false,
        }
    }
}

#[derive(Clone)]
pub struct ControlState {
    pub token: String,
    pub run_id: String,
    pub gate: Arc<Mutex<GateState>>,
    pub status: Arc<Mutex<UpdateStatus>>,
    pub check_requested: Arc<Mutex<bool>>,
    pub restart_requested: Arc<Mutex<bool>>,
    pub pending_launcher: Arc<Mutex<Option<PathBuf>>>,
    pub root: Arc<Mutex<PathBuf>>,
}

pub fn header_authorized(header: &str, token: &str) -> bool {
    if token.len() < 16 {
        return false;
    }
    let Some(value) = header.lines().find_map(|line| {
        let (name, value) = line.split_once(':')?;
        if name.trim().eq_ignore_ascii_case("authorization") {
            Some(value.trim())
        } else {
            None
        }
    }) else {
        return false;
    };
    value
        .strip_prefix("Bearer ")
        .map(|candidate| constant_time_eq(candidate.as_bytes(), token.as_bytes()))
        .unwrap_or(false)
}

fn constant_time_eq(left: &[u8], right: &[u8]) -> bool {
    if left.len() != right.len() {
        return false;
    }
    let mut diff = 0u8;
    for (a, b) in left.iter().zip(right.iter()) {
        diff |= a ^ b;
    }
    diff == 0
}

/// Starts the loopback control server on an ephemeral 127.0.0.1 port.
pub fn start_control_server(state: ControlState) -> Result<(u16, std::thread::JoinHandle<()>), String> {
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|error| error.to_string())?;
    let port = listener.local_addr().map_err(|error| error.to_string())?.port();
    let handle = std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let state = state.clone();
            std::thread::spawn(move || {
                let _ = handle_connection(stream, &state);
            });
        }
    });
    Ok((port, handle))
}

fn handle_connection(mut stream: TcpStream, state: &ControlState) -> std::io::Result<()> {
    stream.set_read_timeout(Some(std::time::Duration::from_secs(5)))?;
    let mut buffer = [0u8; 32 * 1024];
    let read = stream.read(&mut buffer)?;
    if read == 0 {
        return Ok(());
    }
    let request = String::from_utf8_lossy(&buffer[..read]).to_string();
    let head = request.split("\r\n\r\n").next().unwrap_or("");
    let mut lines = head.lines();
    let first = lines.next().unwrap_or("");
    let mut parts = first.split_whitespace();
    let method = parts.next().unwrap_or("");
    let path = parts.next().unwrap_or("");
    let headers = lines.collect::<Vec<_>>().join("\n");
    let body = request.split("\r\n\r\n").nth(1).unwrap_or("");

    if !header_authorized(&headers, &state.token) {
        return respond(stream, 401, "{\"error\":\"unauthorized\"}");
    }
    match (method, path) {
        ("GET", "/v1/status") => {
            let status = state.status.lock().map(|value| value.clone()).unwrap_or_default();
            let json = serde_json::to_string(&status).unwrap_or_else(|_| "{}".into());
            respond(stream, 200, &json)
        }
        ("POST", "/v1/state") => {
            let parsed: Result<GateState, _> = serde_json::from_str(body);
            match parsed {
                Ok(gate) => {
                    if let Ok(mut guard) = state.gate.lock() {
                        *guard = gate;
                    }
                    respond(stream, 200, "{\"ok\":true}")
                }
                Err(_) => respond(stream, 400, "{\"error\":\"bad_request\"}"),
            }
        }
        ("POST", "/v1/lifecycle") => {
            let parsed: Result<LifecycleEvent, _> = serde_json::from_str(body);
            match parsed {
                Ok(event) => {
                    let mut guard = state
                        .gate
                        .lock()
                        .map_err(|_| std::io::Error::new(std::io::ErrorKind::Other, "lock"))?;
                    match apply_lifecycle(&mut guard, &state.run_id, &event) {
                        Ok(applied) => respond(
                            stream,
                            200,
                            if applied {
                                "{\"ok\":true}"
                            } else {
                                "{\"ok\":true,\"ignored\":true}"
                            },
                        ),
                        Err(_) => respond(stream, 400, "{\"error\":\"bad_request\"}"),
                    }
                }
                Err(_) => respond(stream, 400, "{\"error\":\"bad_request\"}"),
            }
        }
        ("POST", "/v1/check") => {
            if let Ok(mut guard) = state.check_requested.lock() {
                *guard = true;
            }
            respond(stream, 200, "{\"ok\":true}")
        }
        ("POST", "/v1/restart") => {
            if let Ok(mut guard) = state.restart_requested.lock() {
                *guard = true;
            }
            respond(stream, 200, "{\"ok\":true}")
        }
        _ => respond(stream, 404, "{\"error\":\"not_found\"}"),
    }
}

fn respond(mut stream: TcpStream, status: u16, body: &str) -> std::io::Result<()> {
    let reason = match status {
        200 => "OK",
        400 => "Bad Request",
        401 => "Unauthorized",
        404 => "Not Found",
        _ => "Error",
    };
    let response = format!(
        "HTTP/1.1 {status} {reason}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n{body}",
        body.len()
    );
    stream.write_all(response.as_bytes())?;
    stream.flush()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gate_requires_interactive_unlocked_and_enabled() {
        let mut gate = GateState {
            interactive: true,
            unlocked: true,
            update_enabled: true,
            ..Default::default()
        };
        assert!(gate_allows_check(&gate));
        gate.interactive = false;
        assert!(!gate_allows_check(&gate));
        gate.interactive = true;
        gate.unlocked = false;
        assert!(!gate_allows_check(&gate));
        gate.unlocked = true;
        gate.update_enabled = false;
        assert!(!gate_allows_check(&gate));
        gate.ready = true;
        gate.version = Some("4.1.0".into());
        assert!(shell_reports_ready(&gate, "4.1.0"));
        assert!(!shell_reports_ready(&gate, "4.2.0"));
        gate.ready = false;
        assert!(!shell_reports_ready(&gate, "4.1.0"));
    }

    #[test]
    fn requires_a_long_token_and_constant_time_bearer_match() {
        let token = "a".repeat(32);
        assert!(header_authorized(&format!("authorization: Bearer {token}"), &token));
        assert!(!header_authorized(&format!("authorization: Bearer {}", "b".repeat(32)), &token));
        assert!(!header_authorized("authorization: Bearer short", "short"));
        assert!(!header_authorized("host: 127.0.0.1", &token));
    }

    #[test]
    fn endpoint_rejects_missing_token_and_accepts_authorized_state() {
        let state = ControlState {
            token: "t".repeat(32),
            run_id: "run-test".into(),
            gate: Arc::new(Mutex::new(GateState::default())),
            status: Arc::new(Mutex::new(UpdateStatus::default())),
            check_requested: Arc::new(Mutex::new(false)),
            restart_requested: Arc::new(Mutex::new(false)),
            pending_launcher: Arc::new(Mutex::new(None)),
            root: Arc::new(Mutex::new(std::env::temp_dir())),
        };
        let (port, _handle) = start_control_server(state.clone()).unwrap();
        let mut unauthorized = TcpStream::connect(("127.0.0.1", port)).unwrap();
        unauthorized
            .write_all(b"GET /v1/status HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n")
            .unwrap();
        let mut response = String::new();
        unauthorized.read_to_string(&mut response).unwrap();
        assert!(response.starts_with("HTTP/1.1 401"));

        let mut authorized = TcpStream::connect(("127.0.0.1", port)).unwrap();
        let body = "{\"interactive\":true,\"unlocked\":true,\"updateEnabled\":true}";
        let request = format!(
            "POST /v1/state HTTP/1.1\r\nHost: 127.0.0.1\r\nauthorization: Bearer {}\r\nContent-Length: {}\r\n\r\n{body}",
            state.token,
            body.len()
        );
        authorized.write_all(request.as_bytes()).unwrap();
        let mut response = String::new();
        authorized.read_to_string(&mut response).unwrap();
        assert!(response.starts_with("HTTP/1.1 200"));
        assert!(gate_allows_check(&state.gate.lock().unwrap()));
    }

    #[test]
    fn lifecycle_is_idempotent_and_ignores_stale_run_ids() {
        let mut gate = GateState::default();
        let event = |run_id: &str, phase: &str| LifecycleEvent {
            run_id: run_id.into(),
            phase: phase.into(),
            version: Some("4.2.0".into()),
        };
        assert_eq!(
            apply_lifecycle(&mut gate, "run-a", &event("run-a", "launching")).unwrap(),
            true
        );
        assert!(!gate.ready);
        assert_eq!(
            apply_lifecycle(&mut gate, "run-a", &event("run-a", "migrationStarted")).unwrap(),
            true
        );
        assert!(gate.migration_started);
        assert!(!gate.ready);
        // Repeating the same phase is harmless.
        assert_eq!(
            apply_lifecycle(&mut gate, "run-a", &event("run-a", "migrationStarted")).unwrap(),
            true
        );
        // A stale launch cannot mark the candidate ready.
        assert_eq!(
            apply_lifecycle(&mut gate, "run-a", &event("run-old", "ready")).unwrap(),
            false
        );
        assert!(!gate.ready);
        assert_eq!(
            apply_lifecycle(&mut gate, "run-a", &event("run-a", "ready")).unwrap(),
            true
        );
        assert!(shell_reports_ready(&gate, "4.2.0"));
        // A failed/stopped event clears readiness but keeps the version for diagnostics.
        assert_eq!(
            apply_lifecycle(&mut gate, "run-a", &event("run-a", "failed")).unwrap(),
            true
        );
        assert!(!shell_reports_ready(&gate, "4.2.0"));
        assert!(apply_lifecycle(&mut gate, "run-a", &event("run-a", "bogus")).is_err());
    }
}
