use std::collections::HashSet;
use std::io::Write;
use std::os::windows::process::CommandExt;
use std::process::{Command, Stdio};

use freefall_windows::audio;
use freefall_windows::win;
use freefall_windows::win::capture;
use freefall_windows::win::probe;
use freefall_windows::winlist;
use tauri::{PhysicalPosition, Position, WebviewWindow};
use windows::Win32::UI::WindowsAndMessaging::{SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE};

use crate::creds;
use crate::state::{ApiKeyValidation, PermissionCheck, RunningWindow};

const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Marks a Blow window with `WDA_EXCLUDEFROMCAPTURE` so Windows.Graphics.Capture
/// never leaks Blow's own HUD or confirmation pill into screenshots sent to models.
pub fn exclude_from_capture(window: &WebviewWindow) -> Result<(), String> {
    let hwnd = window.hwnd().map_err(|e| format!("window hwnd: {e}"))?;
    // SAFETY: `hwnd` is a valid top-level window owned by this process.
    unsafe { SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE) }
        .map_err(|e| format!("SetWindowDisplayAffinity failed: {e}"))
}

pub fn position_hud_top_center(window: &WebviewWindow) {
    if let Ok(Some(monitor)) = window.primary_monitor() {
        let work = monitor.work_area();
        if let Ok(win_size) = window.outer_size() {
            let x = work.position.x + ((work.size.width as i32 - win_size.width as i32) / 2);
            let y = work.position.y + 18;
            let _ = window.set_position(Position::Physical(PhysicalPosition::new(x, y)));
        }
    }
}

pub fn position_confirm_pill(window: &WebviewWindow) {
    if let Ok(Some(monitor)) = window.primary_monitor() {
        let work = monitor.work_area();
        if let Ok(win_size) = window.outer_size() {
            let x = work.position.x + ((work.size.width as i32 - win_size.width as i32) / 2);
            let y = work.position.y + 150;
            let _ = window.set_position(Position::Physical(PhysicalPosition::new(x, y)));
        }
    }
}

/// Lists visible non-excluded running Windows apps for Background mode selection.
pub fn list_running_windows() -> Vec<RunningWindow> {
    let own_pid = std::process::id();
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for raw in probe::raw_windows() {
        if !raw.visible || raw.cloaked || raw.iconic || winlist::is_shell_window(&raw.class) {
            continue;
        }
        let (pid, hwnd) = probe::owner_of(probe::hwnd(raw.hwnd));
        if pid == 0 || pid == own_pid {
            continue;
        }
        let Some(path) = probe::image_path(pid) else {
            continue;
        };
        let exe = path
            .rsplit(['\\', '/'])
            .next()
            .unwrap_or_default()
            .trim_end_matches(".exe")
            .trim_end_matches(".EXE")
            .to_string();
        if exe.is_empty()
            || exe.eq_ignore_ascii_case("ApplicationFrameHost")
            || exe.eq_ignore_ascii_case("WindowsTerminal")
        {
            continue;
        }
        let title = probe::title(hwnd);
        if title.trim().is_empty() {
            continue;
        }
        if seen.insert(exe.to_ascii_lowercase()) {
            out.push(RunningWindow { pid, exe, title });
        }
    }
    out
}

/// Tests that Windows.Graphics.Capture monitor access works in this session
/// without starting a live capture stream (no yellow border flashed).
pub fn check_screen_capture() -> PermissionCheck {
    if let Err(e) = win::init() {
        return PermissionCheck { ok: false, detail: e };
    }
    match capture::probe_screen_capture() {
        Ok(count) => PermissionCheck {
            ok: true,
            detail: format!(
                "WGC ready · {count} monitor{} accessible",
                if count == 1 { "" } else { "s" }
            ),
        },
        Err(e) => PermissionCheck { ok: false, detail: e },
    }
}

/// Tests that the default WASAPI microphone device opens and immediately drops it.
pub fn check_microphone() -> PermissionCheck {
    match audio::probe_microphone() {
        Ok(info) => PermissionCheck {
            ok: true,
            detail: format!("WASAPI ready · {info}"),
        },
        Err(e) => PermissionCheck { ok: false, detail: e },
    }
}

/// Opens the Windows Microphone privacy settings page.
pub fn open_microphone_settings() -> Result<(), String> {
    Command::new("explorer.exe")
        .arg("ms-settings:privacy-microphone")
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("failed to open Windows microphone settings: {e}"))
}

fn sanitize_header_value(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("API key cannot be empty".into());
    }
    if trimmed.chars().any(|c| c.is_control() || c == '"' || c == '\\') {
        return Err("API key contains invalid characters".into());
    }
    Ok(trimmed.to_string())
}

fn curl_status(url: &str, headers: &[String]) -> Result<u16, String> {
    let mut cfg = format!(
        "url = \"{url}\"\nsilent\nshow-error\noutput = \"NUL\"\nwrite-out = \"%{{http_code}}\"\nmax-time = \"8\"\n"
    );
    for h in headers {
        cfg.push_str(&format!("header = \"{h}\"\n"));
    }
    let mut child = Command::new("curl.exe")
        .args(["-K", "-"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map_err(|e| format!("failed to run curl.exe: {e}"))?;
    if let Some(mut stdin) = child.stdin.take() {
        stdin
            .write_all(cfg.as_bytes())
            .map_err(|e| format!("failed to pass request config: {e}"))?;
    }
    let output = child
        .wait_with_output()
        .map_err(|e| format!("validation request failed: {e}"))?;
    let code_str = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let code: u16 = code_str.parse().unwrap_or(0);
    if !output.status.success() && code == 0 {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if stderr.is_empty() {
            "network request failed".into()
        } else {
            stderr
        });
    }
    Ok(code)
}

/// Validates a provider API key (or local Ollama / Demo connectivity) without
/// putting secrets on the command line. If `api_key` is blank, checks the key
/// already saved in Windows Credential Manager.
pub fn validate_api_key(vendor: &str, api_key: &str) -> ApiKeyValidation {
    let v = vendor.trim().to_ascii_lowercase();
    if v == "demo" {
        return ApiKeyValidation {
            ok: true,
            message: "Offline Demo mode ready (no API key needed)".into(),
        };
    }
    if v == "ollama" {
        return match curl_status("http://127.0.0.1:11434/api/tags", &[]) {
            Ok(200..=299) => ApiKeyValidation {
                ok: true,
                message: "Local Ollama server is reachable".into(),
            },
            Ok(code) => ApiKeyValidation {
                ok: false,
                message: format!("Ollama responded with HTTP {code}"),
            },
            Err(e) => ApiKeyValidation {
                ok: false,
                message: format!("Ollama not reachable on localhost:11434 ({e})"),
            },
        };
    }

    let candidate = if api_key.trim().is_empty() {
        match creds::read_secret(&v) {
            Ok(Some(saved)) => saved,
            _ => {
                return ApiKeyValidation {
                    ok: false,
                    message: "Enter an API key to validate".into(),
                };
            }
        }
    } else {
        api_key.to_string()
    };

    let key = match sanitize_header_value(&candidate) {
        Ok(k) => k,
        Err(msg) => {
            return ApiKeyValidation {
                ok: false,
                message: msg,
            };
        }
    };

    let (url, headers): (&str, Vec<String>) = match v.as_str() {
        "gemini" => (
            "https://generativelanguage.googleapis.com/v1beta/models",
            vec![format!("x-goog-api-key: {key}")],
        ),
        "openai" => (
            "https://api.openai.com/v1/models",
            vec![format!("Authorization: Bearer {key}")],
        ),
        "anthropic" => (
            "https://api.anthropic.com/v1/models",
            vec![format!("x-api-key: {key}"), "anthropic-version: 2023-06-01".into()],
        ),
        "openrouter" => (
            "https://openrouter.ai/api/v1/auth/key",
            vec![format!("Authorization: Bearer {key}")],
        ),
        "deepseek" => (
            "https://api.deepseek.com/models",
            vec![format!("Authorization: Bearer {key}")],
        ),
        _ => {
            return ApiKeyValidation {
                ok: false,
                message: format!("Unsupported provider: {vendor}"),
            };
        }
    };

    match curl_status(url, &headers) {
        Ok(200..=299) => ApiKeyValidation {
            ok: true,
            message: format!("Valid {vendor} API key"),
        },
        Ok(401 | 403) => ApiKeyValidation {
            ok: false,
            message: format!("{vendor} rejected this API key (unauthorized)"),
        },
        Ok(code) => ApiKeyValidation {
            ok: false,
            message: format!("{vendor} returned HTTP {code}"),
        },
        Err(e) => ApiKeyValidation {
            ok: false,
            message: format!("Could not reach {vendor}: {e}"),
        },
    }
}
