use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use freefall_client_core::privacy::{CaptureScope, TargetBinding, private_display};
use freefall_client_core::protocol::{BrainEvent, Mode};
use freefall_client_core::runner::Args;
use freefall_client_core::safety::{ConfirmPolicy, UserEvent, UserEventKind};
use freefall_client_core::transport::WsTransport;
use freefall_client_core::{Client, ClientConfig};
use freefall_windows::audio::{PlaybackQueue, WasapiAudio};
use freefall_windows::overlay::WinOverlay;
use freefall_windows::win;
use freefall_windows::{CLIENT_NAME, disclosure};
use tauri::{AppHandle, Emitter, Manager};

use crate::brain_ctl::BrainManager;
use crate::state::{AppStatus, BlowSettings, ConfirmBroker, resolved_live_provider};
use crate::win_ui;

pub struct TaskLaunch {
    pub brain: Arc<BrainManager>,
    pub broker: ConfirmBroker,
    pub settings: BlowSettings,
    pub prompt: String,
    pub mode: Mode,
    pub target_app: Option<String>,
    pub drive_consent: bool,
}

pub struct VoiceLaunch {
    pub brain: Arc<BrainManager>,
    pub broker: ConfirmBroker,
    pub settings: BlowSettings,
    pub mode: Mode,
    pub target_app: Option<String>,
    pub drive_consent: bool,
}

enum VoiceCmd {
    ToggleLive { provider: String, speak: bool },
    TogglePtt,
    StopAll,
}

enum InitialSession {
    Prompt(String),
    Live { provider: String, speak: bool },
    Ptt,
}

struct ActiveSession {
    stop: Arc<AtomicBool>,
    voice_tx: Sender<VoiceCmd>,
    playback: Arc<Mutex<Option<Arc<PlaybackQueue>>>>,
}

#[derive(Default)]
pub struct SessionController {
    active: Mutex<Option<ActiveSession>>,
    status: Mutex<AppStatus>,
    status_text: Mutex<String>,
}

impl SessionController {
    pub fn new() -> Self {
        Self {
            active: Mutex::new(None),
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

    /// Immediately cancels confirmations, flushes WASAPI playback from the
    /// caller thread, and trips the session stop flag (equivalent to Esc twice).
    pub fn stop(&self, broker: &ConfirmBroker) -> bool {
        broker.cancel_all();
        let guard = self.active.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(session) = guard.as_ref() {
            if let Some(q) = session.playback.lock().unwrap_or_else(|e| e.into_inner()).as_ref() {
                q.flush();
            }
            let _ = session.voice_tx.send(VoiceCmd::StopAll);
            session.stop.store(true, Ordering::SeqCst);
            return true;
        }
        false
    }

    pub fn start_task(self: &Arc<Self>, app: AppHandle, mut launch: TaskLaunch) -> Result<(), String> {
        launch.prompt = launch.prompt.trim().to_string();
        if launch.prompt.is_empty() {
            return Err("Enter a prompt first".into());
        }
        validate_mode_inputs(
            launch.mode,
            launch.target_app.as_deref(),
            launch.drive_consent || launch.settings.drive_consent,
        )?;

        let prompt = launch.prompt.clone();
        self.spawn_session(
            app,
            SessionParams {
                brain: launch.brain,
                broker: launch.broker,
                settings: launch.settings,
                mode: launch.mode,
                target_app: launch.target_app,
                drive_consent: launch.drive_consent,
                initial: InitialSession::Prompt(prompt),
            },
        )
    }

    /// Toggles `Ctrl+D` voice: Live full-duplex when a Live provider is
    /// configured, otherwise Push-to-Talk STT fallback.
    pub fn toggle_voice(self: &Arc<Self>, app: AppHandle, launch: VoiceLaunch) -> Result<&'static str, String> {
        let live_provider = resolved_live_provider(&launch.settings);
        let kind = if live_provider.is_some() { "live" } else { "ptt" };

        {
            let guard = self.active.lock().unwrap_or_else(|e| e.into_inner());
            if let Some(session) = guard.as_ref() {
                let cmd = match live_provider {
                    Some(provider) => VoiceCmd::ToggleLive {
                        provider,
                        speak: launch.settings.speak_replies,
                    },
                    None => VoiceCmd::TogglePtt,
                };
                session
                    .voice_tx
                    .send(cmd)
                    .map_err(|_| "active session is closing; try again".to_string())?;
                return Ok(kind);
            }
        }

        validate_mode_inputs(
            launch.mode,
            launch.target_app.as_deref(),
            launch.drive_consent || launch.settings.drive_consent,
        )?;
        let initial = match live_provider {
            Some(provider) => InitialSession::Live {
                provider,
                speak: launch.settings.speak_replies,
            },
            None => InitialSession::Ptt,
        };
        self.spawn_session(
            app,
            SessionParams {
                brain: launch.brain,
                broker: launch.broker,
                settings: launch.settings,
                mode: launch.mode,
                target_app: launch.target_app,
                drive_consent: launch.drive_consent,
                initial,
            },
        )?;
        Ok(kind)
    }

    fn spawn_session(self: &Arc<Self>, app: AppHandle, params: SessionParams) -> Result<(), String> {
        let stop_flag = Arc::new(AtomicBool::new(false));
        let (voice_tx, voice_rx) = mpsc::channel();
        let playback_slot = Arc::new(Mutex::new(None));
        {
            let mut active = self.active.lock().unwrap_or_else(|e| e.into_inner());
            if active.is_some() {
                return Err("A task is already running; press Stop first".into());
            }
            *active = Some(ActiveSession {
                stop: Arc::clone(&stop_flag),
                voice_tx,
                playback: Arc::clone(&playback_slot),
            });
        }

        let controller = Arc::clone(self);
        std::thread::Builder::new()
            .name("blow-session".into())
            .spawn(move || {
                let res = run_session_thread(&controller, &app, &params, &stop_flag, &voice_rx, &playback_slot);
                {
                    let mut active = controller.active.lock().unwrap_or_else(|e| e.into_inner());
                    *active = None;
                }
                if let Some(pill) = app.get_webview_window("confirm") {
                    let _ = pill.hide();
                }
                let _ = app.emit(
                    "blow://voice-mode",
                    serde_json::json!({ "active": false, "kind": "none", "provider": null }),
                );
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

struct SessionParams {
    brain: Arc<BrainManager>,
    broker: ConfirmBroker,
    settings: BlowSettings,
    mode: Mode,
    target_app: Option<String>,
    drive_consent: bool,
    initial: InitialSession,
}

fn validate_mode_inputs(mode: Mode, target_app: Option<&str>, drive_consent: bool) -> Result<(), String> {
    if mode == Mode::Background && target_app.is_none_or(|s| s.trim().is_empty()) {
        return Err("Background mode requires selecting a running target window".into());
    }
    if mode == Mode::Drive && !drive_consent {
        return Err("Drive mode requires accepting the Drive consent disclosure in Settings".into());
    }
    Ok(())
}

fn run_session_thread(
    controller: &SessionController,
    app: &AppHandle,
    params: &SessionParams,
    stop_flag: &Arc<AtomicBool>,
    voice_rx: &Receiver<VoiceCmd>,
    playback_slot: &Arc<Mutex<Option<Arc<PlaybackQueue>>>>,
) -> Result<String, String> {
    let brain = &params.brain;
    let broker = &params.broker;
    let settings = &params.settings;
    let mode = params.mode;
    let target_app = params.target_app.as_deref();
    let drive_consent = params.drive_consent || settings.drive_consent;
    let is_voice_session = !matches!(params.initial, InitialSession::Prompt(_));

    controller.set_status(
        app,
        if is_voice_session {
            AppStatus::Listening
        } else {
            AppStatus::Acting
        },
        "Connecting to brain…",
    );
    let (url, owner_token, note) = brain.ensure(settings)?;
    if let Some(n) = note {
        let _ = app.emit("blow://log", n);
    }

    win::init()?;
    let target: Option<TargetBinding> = target_app.map(win::find_target).transpose()?;
    let backends = win::backends(target, mode == Mode::Background)?;
    let monitor = win::monitor::Monitor::start()?;
    let audio = WasapiAudio::new();
    let playback_handle = audio.playback_handle();
    *playback_slot.lock().unwrap_or_else(|e| e.into_inner()) = Some(Arc::clone(&playback_handle));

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

    let prompt_label = match &params.initial {
        InitialSession::Prompt(p) => Some(p.clone()),
        InitialSession::Live { .. } | InitialSession::Ptt => None,
    };
    let args_summary = Args {
        brain: url.clone(),
        text: prompt_label,
        mode,
        private: target_app.map(str::to_string),
        fake: false,
        seconds: if is_voice_session { 1800 } else { 120 },
        yes: true,
        drive_consent,
    };
    let _ = app.emit("blow://log", disclosure(&args_summary));

    let transport = WsTransport::connect(&url, Duration::from_secs(5))?;
    let mut client = Client::new(cfg, transport, backends);
    client.set_audio(Box::new(audio));
    match WinOverlay::new() {
        Ok(overlay) => client.set_overlay(Box::new(overlay)),
        Err(e) => {
            let _ = app.emit("blow://log", format!("overlay disabled: {e}"));
        }
    }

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

    let mut live_session_opened = false;
    match &params.initial {
        InitialSession::Prompt(prompt) => {
            client.send_text(prompt)?;
        }
        InitialSession::Live { provider, speak } => {
            client.start_live(Some(provider.clone()), *speak)?;
            live_session_opened = true;
            let _ = app.emit(
                "blow://voice-mode",
                serde_json::json!({ "active": true, "kind": "live", "provider": provider }),
            );
            controller.set_status(app, AppStatus::Listening, format!("Live ({provider})… Ctrl+D to stop"));
        }
        InitialSession::Ptt => {
            client.start_ptt()?;
            let _ = app.emit(
                "blow://voice-mode",
                serde_json::json!({ "active": true, "kind": "ptt", "provider": null }),
            );
            controller.set_status(app, AppStatus::Listening, "Listening (PTT)… press Ctrl+D to send");
        }
    }

    let mut seen_said = 0usize;
    let mut seen_labels = 0usize;
    let deadline = Instant::now() + Duration::from_secs(if is_voice_session { 1800 } else { 120 });
    let mut last_frame = Instant::now();
    let mut ptt_sent = false;

    let outcome = 'session_loop: loop {
        if Instant::now() >= deadline {
            break Err("Timed out waiting for task completion".into());
        }
        while let Ok(cmd) = voice_rx.try_recv() {
            match cmd {
                VoiceCmd::ToggleLive { provider, speak } => {
                    if client.is_live() || client.is_capturing_audio() {
                        client.stop_live()?;
                        let _ = app.emit(
                            "blow://voice-mode",
                            serde_json::json!({ "active": false, "kind": "live", "provider": provider }),
                        );
                        controller.set_status(app, AppStatus::Idle, "Live stopped");
                        if matches!(params.initial, InitialSession::Live { .. }) {
                            break 'session_loop Ok("Live session ended".into());
                        }
                    } else {
                        client.start_live(Some(provider.clone()), speak)?;
                        live_session_opened = true;
                        let _ = app.emit(
                            "blow://voice-mode",
                            serde_json::json!({ "active": true, "kind": "live", "provider": provider }),
                        );
                        controller.set_status(app, AppStatus::Listening, format!("Live ({provider})… Ctrl+D to stop"));
                    }
                }
                VoiceCmd::TogglePtt => {
                    if client.is_capturing_audio() {
                        client.end_ptt()?;
                        ptt_sent = true;
                        let _ = app.emit(
                            "blow://voice-mode",
                            serde_json::json!({ "active": false, "kind": "ptt", "provider": null }),
                        );
                        controller.set_status(app, AppStatus::Acting, "Transcribing…");
                    } else {
                        client.start_ptt()?;
                        ptt_sent = false;
                        let _ = app.emit(
                            "blow://voice-mode",
                            serde_json::json!({ "active": true, "kind": "ptt", "provider": null }),
                        );
                        controller.set_status(app, AppStatus::Listening, "Listening (PTT)… press Ctrl+D to send");
                    }
                }
                VoiceCmd::StopAll => {
                    client.flush_audio_output();
                    if client.is_live() || live_session_opened {
                        let _ = client.stop_live();
                        live_session_opened = false;
                    }
                }
            }
        }

        client.poll_user()?;
        if client.stopped() {
            playback_handle.flush();
            break Ok("Stopped (Esc twice / Stop button)".to_string());
        }
        client.pump_audio()?;

        let timeout = if client.is_capturing_audio() || client.is_live() {
            Duration::from_millis(20)
        } else {
            Duration::from_millis(80)
        };
        let event = client.pump(timeout)?;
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
            playback_handle.flush();
            break Ok("Stopped (Esc twice / Stop button)".to_string());
        }
        match event {
            Some(BrainEvent::LiveState(s)) => {
                let _ = app.emit("blow://live-state", &s);
                let _ = app.emit(
                    "blow://voice-mode",
                    serde_json::json!({ "active": s.on, "kind": "live", "provider": s.provider }),
                );
                if let Some(err) = s.error.clone() {
                    controller.set_status(app, AppStatus::Error, err.clone());
                    if matches!(params.initial, InitialSession::Live { .. }) && !s.on {
                        break Err(err);
                    }
                } else if s.on {
                    controller.set_status(
                        app,
                        AppStatus::Listening,
                        format!("Live ({})", s.provider.as_deref().unwrap_or("voice")),
                    );
                } else if matches!(params.initial, InitialSession::Live { .. }) && live_session_opened {
                    break Ok("Live session ended".to_string());
                }
            }
            Some(BrainEvent::LiveTranscript(t)) => {
                let _ = app.emit("blow://live-transcript", &t);
            }
            Some(BrainEvent::LiveActivity(a)) => {
                if a.interrupted == Some(true) {
                    playback_handle.flush();
                }
                let _ = app.emit("blow://live-activity", &a);
            }
            Some(BrainEvent::TaskUpdated(t)) => match t.state.as_str() {
                "done" if !client.is_live() => break Ok("Done".to_string()),
                "stopped" if !client.is_live() => break Err("Task stopped".into()),
                _ => {}
            },
            Some(BrainEvent::Error(e)) => {
                if ptt_sent && matches!(e.code.as_str(), "audio_empty" | "audio_busy") {
                    break Err(e.message);
                }
                if !client.is_live() {
                    break Err(format!("{}: {}", e.code, e.message));
                }
                controller.set_status(app, AppStatus::Error, format!("{}: {}", e.code, e.message));
            }
            _ => {}
        }
        if last_frame.elapsed() >= Duration::from_secs(1) {
            client.capture_once()?;
            last_frame = Instant::now();
        }
    };

    playback_handle.flush();
    client.clear_overlay();
    if client.is_live() {
        let _ = client.stop_live();
    }
    let released = client.release_input();
    if !released.is_empty() {
        let _ = app.emit("blow://log", format!("Released held input: {}", released.join(", ")));
    }
    outcome
}
