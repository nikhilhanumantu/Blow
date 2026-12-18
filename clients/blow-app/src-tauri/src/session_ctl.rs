use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use freefall_client_core::privacy::{CaptureScope, TargetBinding, private_display};
use freefall_client_core::protocol::{BrainEvent, Mode};
use freefall_client_core::runner::Args;
use freefall_client_core::safety::{ConfirmPolicy, Decision, UserEvent, UserEventKind};
use freefall_client_core::transport::WsTransport;
use freefall_client_core::{Client, ClientConfig};
use freefall_windows::win;
use freefall_windows::{CLIENT_NAME, disclosure};
use tauri::{AppHandle, Emitter, Manager};

use crate::brain_ctl::BrainManager;
use crate::state::{AppStatus, BlowSettings, ConfirmBroker};
use crate::win_ui;

#[derive(Default)]
pub struct SessionController {
    active_stop: Mutex<Option<Arc<AtomicBool>>>,
    status: Mutex<AppStatus>,
    status_text: Mutex<String>,
}

impl SessionController {
    pub fn new() -> Self {
        Self {
            active_stop: Mutex::new(None),
            status: Mutex::new(AppStatus::Idle),
            status_text: Mutex::new("Ready".into()),
        }
    }

    pub fn current_status(&self) -> (AppStatus, String) {
        let s = *self.status.lock().unwrap_or_else(|e| e.into_inner());
        let txt = self.status_text.lock().unwrap_or_else(|e| e.into_inner()).clone();
        (s, txt)
    }

    pub fn set_status(&self, app: &AppHandle, status: AppStatus, text: impl Into<String>) {
        let text = text.into();
        *self.status.lock().unwrap_or_else(|e| e.into_inner()) = status;
        *self.status_text.lock().unwrap_or_else(|e| e.into_inner()) = text.clone();
        let _ = app.emit("blow://status", serde_json::json!({ "status": status, "text": text }));
        if let Some(tray) = app.tray_by_id("blow-tray") {
            let _ = tray.set_tooltip(Some(format!("Blow — {}: {text}", status.as_label())));
        }
    }

    pub fn stop(&self, broker: &ConfirmBroker) -> bool {
        broker.cancel_all();
        let guard = self.active_stop.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(flag) = guard.as_ref() {
            flag.store(true, Ordering::SeqCst);
            return true;
        }
        false
    }

    pub fn start_task(
        self: &Arc<Self>,
        app: AppHandle,
        brain: Arc<BrainManager>,
        broker: ConfirmBroker,
        settings: BlowSettings,
        prompt: String,
        mode: Mode,
        target_app: Option<String>,
        drive_consent: bool,
    ) -> Result<(), String> {
        let prompt = prompt.trim().to_string();
        if prompt.is_empty() {
            return Err("Enter a prompt first".into());
        }
        if mode == Mode::Background && target_app.as_deref().is_none_or(|s| s.trim().is_empty()) {
            return Err("Background mode requires selecting a running target window".into());
        }
        if mode == Mode::Drive && !(drive_consent || settings.drive_consent) {
            return Err("Drive mode requires accepting the Drive consent disclosure in Settings".into());
        }

        let stop_flag = Arc::new(AtomicBool::new(false));
        {
            let mut active = self.active_stop.lock().unwrap_or_else(|e| e.into_inner());
            if active.is_some() {
                return Err("A task is already running; press Stop first".into());
            }
            *active = Some(Arc::clone(&stop_flag));
        }

        let controller = Arc::clone(self);
        std::thread::Builder::new()
            .name("blow-session".into())
            .spawn(move || {
                let res = run_session_thread(
                    &controller,
                    &app,
                    &brain,
                    &broker,
                    &settings,
                    &prompt,
                    mode,
                    target_app.as_deref(),
                    drive_consent || settings.drive_consent,
                    &stop_flag,
                );
                {
                    let mut active = controller.active_stop.lock().unwrap_or_else(|e| e.into_inner());
                    *active = None;
                }
                if let Some(pill) = app.get_webview_window("confirm") {
                    let _ = pill.hide();
                }
                match res {
                    Ok(summary) => {
                        controller.set_status(&app, AppStatus::Idle, summary.clone());
                        let _ = app.emit(
                            "blow://task-done",
                            serde_json::json!({ "ok": true, "message": summary }),
                        );
                    }
                    Err(err) => {
                        controller.set_status(&app, AppStatus::Error, err.clone());
                        let _ = app.emit("blow://task-done", serde_json::json!({ "ok": false, "message": err }));
                    }
                }
            })
            .map_err(|e| format!("spawn session thread: {e}"))?;
        Ok(())
    }
}

#[allow(clippy::too_many_arguments)]
fn run_session_thread(
    controller: &SessionController,
    app: &AppHandle,
    brain: &BrainManager,
    broker: &ConfirmBroker,
    settings: &BlowSettings,
    prompt: &str,
    mode: Mode,
    target_app: Option<&str>,
    drive_consent: bool,
    stop_flag: &Arc<AtomicBool>,
) -> Result<String, String> {
    controller.set_status(app, AppStatus::Acting, "Connecting to brain…");
    let (url, owner_token, note) = brain.ensure(settings)?;
    if let Some(n) = note {
        let _ = app.emit("blow://log", n);
    }

    win::init()?;
    let target: Option<TargetBinding> = target_app.map(win::find_target).transpose()?;
    let backends = win::backends(target, mode == Mode::Background)?;
    let monitor = win::monitor::Monitor::start()?;

    let mut cfg = ClientConfig::new(CLIENT_NAME);
    cfg.owner_token = owner_token;
    cfg.mode = mode;
    cfg.drive_consent = mode == Mode::Drive && drive_consent;

    let app_for_confirm = app.clone();
    let broker_for_confirm = broker.clone();
    cfg.confirm = ConfirmPolicy::Ask(Arc::new(move |req| {
        let timeout = Duration::from_secs_f64(req.countdown_s.clamp(5.0, 120.0));
        let approved = broker_for_confirm.ask(req, timeout, |payload| {
            if let Some(pill) = app_for_confirm.get_webview_window("confirm") {
                win_ui::position_confirm_pill(&pill);
                let _ = pill.show();
            }
            let _ = app_for_confirm.emit("blow://confirm-request", payload);
        });
        if let Some(pill) = app_for_confirm.get_webview_window("confirm") {
            let _ = pill.hide();
        }
        approved
    }));

    if let (Some(name), Some(binding)) = (target_app, target) {
        let display = match backends.capture.displays().as_slice() {
            [] => return Err("no display found".into()),
            [only] => only.id,
            displays => private_display(binding, displays, &backends.capture.windows())
                .ok_or_else(|| format!("no visible window of {name:?} on any display"))?,
        };
        cfg.scope = CaptureScope::Private {
            display,
            binding,
            name: name.to_string(),
        };
    }

    let args_summary = Args {
        brain: url.clone(),
        text: Some(prompt.to_string()),
        mode,
        private: target_app.map(str::to_string),
        fake: false,
        seconds: 120,
        yes: true,
        drive_consent,
    };
    let _ = app.emit("blow://log", disclosure(&args_summary));

    let transport = WsTransport::connect(&url, Duration::from_secs(5))?;
    let mut client = Client::new(cfg, transport, backends);

    let stop_check = Arc::clone(stop_flag);
    let mut synthetic_stop_sent = false;
    let clock = Instant::now();
    let monitor_box: Box<dyn FnMut() -> Vec<UserEvent>> = Box::new(move || {
        let mut events = monitor.drain();
        if stop_check.load(Ordering::SeqCst) && !synthetic_stop_sent {
            synthetic_stop_sent = true;
            let t = clock.elapsed().as_secs_f64();
            events.push(UserEvent {
                kind: UserEventKind::KeyDown { escape: true },
                tag: 0,
                t,
            });
            events.push(UserEvent {
                kind: UserEventKind::KeyDown { escape: true },
                tag: 0,
                t: t + 0.01,
            });
        }
        events
    });
    client.set_user_monitor(monitor_box);

    client.start(Duration::from_secs(5))?;
    let _ = client.capture_once()?;
    client.send_text(prompt)?;

    let mut seen_said = 0usize;
    let mut seen_labels = 0usize;
    let deadline = Instant::now() + Duration::from_secs(120);
    let mut last_frame = Instant::now();

    let outcome = loop {
        if Instant::now() >= deadline {
            break Err("Timed out waiting for task completion".into());
        }
        client.poll_user()?;
        if client.stopped() {
            break Ok("Stopped (Esc twice / Stop button)".to_string());
        }
        let event = client.pump(Duration::from_millis(80))?;
        while seen_said < client.said.len() {
            let msg = client.said[seen_said].clone();
            seen_said += 1;
            let _ = app.emit("blow://say", msg);
        }
        while seen_labels < client.labels.len() {
            let lbl = client.labels[seen_labels].clone();
            seen_labels += 1;
            let st = if lbl.eq_ignore_ascii_case("listening") {
                AppStatus::Listening
            } else if lbl.eq_ignore_ascii_case("paused") {
                AppStatus::Idle
            } else {
                AppStatus::Acting
            };
            controller.set_status(app, st, lbl);
        }
        if client.stopped() {
            break Ok("Stopped (Esc twice / Stop button)".to_string());
        }
        match event {
            Some(BrainEvent::TaskUpdated(t)) => match t.state.as_str() {
                "done" => break Ok("Done".to_string()),
                "stopped" => break Err("Task stopped".into()),
                _ => {}
            },
            Some(BrainEvent::Error(e)) => break Err(format!("{}: {}", e.code, e.message)),
            _ => {}
        }
        if last_frame.elapsed() >= Duration::from_secs(1) {
            client.capture_once()?;
            last_frame = Instant::now();
        }
    };

    let released = client.release_input();
    if !released.is_empty() {
        let _ = app.emit("blow://log", format!("Released held input: {}", released.join(", ")));
    }
    let _ = Decision::Ignore;
    outcome
}
