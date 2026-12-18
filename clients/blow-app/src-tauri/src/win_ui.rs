use std::collections::HashSet;

use freefall_windows::win::probe;
use freefall_windows::winlist;
use tauri::{PhysicalPosition, Position, WebviewWindow};
use windows::Win32::UI::WindowsAndMessaging::{SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE};

use crate::state::RunningWindow;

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
