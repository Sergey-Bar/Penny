use serde::{Deserialize, Serialize};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::{Arc, Mutex};

/// Gate reported by Electron. Updates only run while the app is interactive, unlocked and enabled.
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
}

pub fn gate_allows_check(gate: &GateState) -> bool {
    gate.interactive && gate.unlocked && gate.update_enabled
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
    pub gate: Arc<Mutex<GateState>>,
    pub status: Arc<Mutex<UpdateStatus>>,
    pub check_requested: Arc<Mutex<bool>>,
    pub restart_requested: Arc<Mutex<bool>>,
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
            gate: Arc::new(Mutex::new(GateState::default())),
            status: Arc::new(Mutex::new(UpdateStatus::default())),
            check_requested: Arc::new(Mutex::new(false)),
            restart_requested: Arc::new(Mutex::new(false)),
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
}
