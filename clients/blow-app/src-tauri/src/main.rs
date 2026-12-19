#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
#![cfg_attr(not(windows), allow(dead_code, unused_imports))]

mod creds;
mod state;

#[cfg(windows)]
mod brain_ctl;
#[cfg(windows)]
mod session_ctl;
#[cfg(windows)]
mod win_ui;

#[cfg(windows)]
mod desktop {
    use std::sync::{Arc, Mutex};

    use freefall_client_core::protocol::Mode;
    use tauri::menu::{Menu, MenuItem};
    use tauri::tray::TrayIconBuilder;
    use tauri::{AppHandle, Emitter, Manager, RunEvent, State, WindowEvent};
    use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

    use crate::brain_ctl::BrainManager;
    use crate::creds;
    use crate::session_ctl::SessionController;
    use crate::state::{
        ApiKeyValidation, AppStatus, BlowSettings, ConfirmBroker, PROVIDERS, PermissionCheck, ProviderPreset,
        RunningWindow, load_settings_from, save_settings_to, settings_path,
    };
    use crate::win_ui;

    pub struct AppState {
        pub brain: Arc<BrainManager>,
        pub session: Arc<SessionController>,
        pub broker: ConfirmBroker,
        pub settings: Mutex<BlowSettings>,
    }

    #[derive(serde::Serialize)]
    pub struct ProviderKeyStatus {
        pub vendor: &'static str,
        pub label: &'static str,
        pub default_model: &'static str,
        pub needs_key: bool,
        pub has_key: bool,
    }

    #[derive(serde::Serialize)]
    pub struct Snapshot {
        pub status: AppStatus,
        pub status_text: String,
        pub settings: BlowSettings,
        pub providers: Vec<ProviderKeyStatus>,
    }

    fn key_statuses() -> Vec<ProviderKeyStatus> {
        PROVIDERS
            .iter()
            .map(|p: &ProviderPreset| ProviderKeyStatus {
                vendor: p.vendor,
                label: p.label,
                default_model: p.default_model,
                needs_key: p.needs_key,
                has_key: !p.needs_key || creds::has_secret(p.vendor),
            })
            .collect()
    }

    fn toggle_hud(app: &AppHandle) {
        if let Some(hud) = app.get_webview_window("hud") {
            let visible = hud.is_visible().unwrap_or(false);
            if visible {
                let _ = hud.hide();
            } else {
                win_ui::position_hud_top_center(&hud);
                let _ = hud.show();
                let _ = hud.set_focus();
            }
        }
    }

    #[tauri::command]
    fn get_snapshot(state: State<'_, AppState>) -> Snapshot {
        let (status, status_text) = state.session.current_status();
        let settings = state.settings.lock().unwrap_or_else(|e| e.into_inner()).clone();
        Snapshot {
            status,
            status_text,
            settings,
            providers: key_statuses(),
        }
    }

    #[tauri::command]
    fn save_settings(app: AppHandle, state: State<'_, AppState>, settings: BlowSettings) -> Result<Snapshot, String> {
        save_settings_to(&settings_path(), &settings)?;
        {
            let mut guard = state.settings.lock().unwrap_or_else(|e| e.into_inner());
            *guard = settings.clone();
        }
        let brain = Arc::clone(&state.brain);
        let session = Arc::clone(&state.session);
        std::thread::spawn(move || match brain.restart(&settings) {
            Ok((_url, _tok, note)) => {
                session.set_status(&app, AppStatus::Idle, note.unwrap_or_else(|| "Brain ready".into()));
            }
            Err(e) => {
                session.set_status(&app, AppStatus::Error, e);
            }
        });
        Ok(get_snapshot(state))
    }

    #[tauri::command]
    fn save_api_key(
        app: AppHandle,
        state: State<'_, AppState>,
        vendor: String,
        api_key: String,
    ) -> Result<Snapshot, String> {
        creds::write_secret(&vendor, &api_key)?;
        let settings = state.settings.lock().unwrap_or_else(|e| e.into_inner()).clone();
        let brain = Arc::clone(&state.brain);
        let session = Arc::clone(&state.session);
        std::thread::spawn(move || match brain.restart(&settings) {
            Ok((_url, _tok, note)) => {
                session.set_status(&app, AppStatus::Idle, note.unwrap_or_else(|| "API key saved".into()));
            }
            Err(e) => {
                session.set_status(&app, AppStatus::Error, e);
            }
        });
        Ok(get_snapshot(state))
    }

    #[tauri::command]
    fn delete_api_key(state: State<'_, AppState>, vendor: String) -> Result<Snapshot, String> {
        creds::delete_secret(&vendor)?;
        Ok(get_snapshot(state))
    }

    #[tauri::command]
    fn list_windows() -> Vec<RunningWindow> {
        win_ui::list_running_windows()
    }

    #[tauri::command]
    fn run_task(
        app: AppHandle,
        state: State<'_, AppState>,
        prompt: String,
        mode: String,
        target_app: Option<String>,
        drive_consent: bool,
    ) -> Result<(), String> {
        let parsed_mode = Mode::parse(&mode).ok_or_else(|| format!("unknown mode {mode:?}"))?;
        let settings = state.settings.lock().unwrap_or_else(|e| e.into_inner()).clone();
        state.session.start_task(
            app,
            crate::session_ctl::TaskLaunch {
                brain: Arc::clone(&state.brain),
                broker: state.broker.clone(),
                settings,
                prompt,
                mode: parsed_mode,
                target_app,
                drive_consent,
            },
        )
    }

    #[tauri::command]
    fn stop_task(app: AppHandle, state: State<'_, AppState>) -> bool {
        let stopped = state.session.stop(&state.broker);
        if stopped {
            state.session.set_status(&app, AppStatus::Idle, "Stopping…");
        }
        stopped
    }

    #[tauri::command]
    fn toggle_voice(
        app: AppHandle,
        state: State<'_, AppState>,
        mode: String,
        target_app: Option<String>,
        drive_consent: bool,
    ) -> Result<&'static str, String> {
        let parsed_mode = Mode::parse(&mode).ok_or_else(|| format!("unknown mode {mode:?}"))?;
        let settings = state.settings.lock().unwrap_or_else(|e| e.into_inner()).clone();
        state.session.toggle_voice(
            app,
            crate::session_ctl::VoiceLaunch {
                brain: Arc::clone(&state.brain),
                broker: state.broker.clone(),
                settings,
                mode: parsed_mode,
                target_app,
                drive_consent,
            },
        )
    }

    #[tauri::command]
    fn answer_confirm(app: AppHandle, state: State<'_, AppState>, confirm_id: String, approved: bool) -> bool {
        let resolved = state.broker.resolve(&confirm_id, approved);
        if let Some(pill) = app.get_webview_window("confirm") {
            let _ = pill.hide();
        }
        resolved
    }

    #[tauri::command]
    fn hide_hud(app: AppHandle) {
        if let Some(hud) = app.get_webview_window("hud") {
            let _ = hud.hide();
        }
    }

    #[tauri::command]
    fn open_workspace(app: AppHandle) {
        if let Some(main) = app.get_webview_window("main") {
            let _ = main.unminimize();
            let _ = main.show();
            let _ = main.set_focus();
        }
    }

    #[tauri::command]
    fn launch_desktop_hud(app: AppHandle) {
        if let Some(main) = app.get_webview_window("main") {
            let _ = main.hide();
        }
        if let Some(hud) = app.get_webview_window("hud") {
            win_ui::position_hud_top_center(&hud);
            let _ = hud.show();
            let _ = hud.set_focus();
        }
    }

    #[tauri::command]
    async fn check_screen_capture() -> PermissionCheck {
        tauri::async_runtime::spawn_blocking(win_ui::check_screen_capture)
            .await
            .unwrap_or_else(|e| PermissionCheck {
                ok: false,
                detail: format!("screen capture probe failed: {e}"),
            })
    }

    #[tauri::command]
    async fn check_microphone() -> PermissionCheck {
        tauri::async_runtime::spawn_blocking(win_ui::check_microphone)
            .await
            .unwrap_or_else(|e| PermissionCheck {
                ok: false,
                detail: format!("microphone probe failed: {e}"),
            })
    }

    #[tauri::command]
    fn open_microphone_settings() -> Result<(), String> {
        win_ui::open_microphone_settings()
    }

    #[tauri::command]
    async fn validate_api_key(vendor: String, api_key: String) -> ApiKeyValidation {
        tauri::async_runtime::spawn_blocking(move || win_ui::validate_api_key(&vendor, &api_key))
            .await
            .unwrap_or_else(|e| ApiKeyValidation {
                ok: false,
                message: format!("API key validation failed: {e}"),
            })
    }

    pub fn run() {
        let settings = load_settings_from(&settings_path());
        let brain = Arc::new(BrainManager::new());
        let session = Arc::new(SessionController::new());
        let broker = ConfirmBroker::new();

        let app_state = AppState {
            brain: Arc::clone(&brain),
            session: Arc::clone(&session),
            broker: broker.clone(),
            settings: Mutex::new(settings.clone()),
        };

        let hud_hotkey = Shortcut::new(Some(Modifiers::CONTROL), Code::Space);
        let mic_hotkey = Shortcut::new(Some(Modifiers::CONTROL), Code::KeyD);

        let app = tauri::Builder::default()
            .manage(app_state)
            .plugin(
                tauri_plugin_global_shortcut::Builder::new()
                    .with_handler(move |app, shortcut, event| {
                        if event.state() == ShortcutState::Pressed {
                            if shortcut == &hud_hotkey {
                                toggle_hud(app);
                            } else if shortcut == &mic_hotkey {
                                let _ = app.emit("blow://toggle-mic", ());
                            }
                        }
                    })
                    .build(),
            )
            .on_window_event(|window, event| {
                if window.label() == "main"
                    && let WindowEvent::CloseRequested { api, .. } = event
                {
                    let onboarding_done = window
                        .app_handle()
                        .state::<AppState>()
                        .settings
                        .lock()
                        .unwrap_or_else(|e| e.into_inner())
                        .onboarding_done;
                    if onboarding_done {
                        api.prevent_close();
                        let _ = window.hide();
                    }
                }
            })
            .setup(move |app| {
                for label in ["main", "hud", "confirm"] {
                    if let Some(win) = app.get_webview_window(label) {
                        win_ui::exclude_from_capture(&win)
                            .map_err(|e| std::io::Error::other(format!("{label}: {e}")))?;
                        if label == "hud" {
                            win_ui::position_hud_top_center(&win);
                        } else if label == "confirm" {
                            win_ui::position_confirm_pill(&win);
                        }
                    }
                }

                // Skydive-style launch: first run opens the setup wizard inside
                // `main`; subsequent launches go straight to System Tray + floating HUD.
                if settings.onboarding_done {
                    if let Some(main) = app.get_webview_window("main") {
                        let _ = main.hide();
                    }
                    if let Some(hud) = app.get_webview_window("hud") {
                        win_ui::position_hud_top_center(&hud);
                        let _ = hud.show();
                    }
                } else if let Some(main) = app.get_webview_window("main") {
                    let _ = main.show();
                    let _ = main.set_focus();
                }

                let workspace_item = MenuItem::with_id(app, "workspace", "Open BLOW Workspace", true, None::<&str>)?;
                let show_item = MenuItem::with_id(app, "show", "Quick HUD (Ctrl+Space)", true, None::<&str>)?;
                let settings_item = MenuItem::with_id(app, "settings", "Settings", true, None::<&str>)?;
                let quit_item = MenuItem::with_id(app, "quit", "Quit Blow", true, None::<&str>)?;
                let menu = Menu::with_items(app, &[&workspace_item, &show_item, &settings_item, &quit_item])?;

                let mut tray_builder = TrayIconBuilder::with_id("blow-tray")
                    .menu(&menu)
                    .tooltip("Blow — Idle: Starting brain…")
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "workspace" => {
                            if let Some(main) = app.get_webview_window("main") {
                                let _ = main.unminimize();
                                let _ = main.show();
                                let _ = main.set_focus();
                            }
                        }
                        "show" => toggle_hud(app),
                        "settings" => {
                            if let Some(main) = app.get_webview_window("main") {
                                let _ = main.unminimize();
                                let _ = main.show();
                                let _ = main.set_focus();
                            }
                            let _ = app.emit("blow://open-settings", ());
                        }
                        "quit" => {
                            let state = app.state::<AppState>();
                            state.session.stop(&state.broker);
                            state.brain.stop();
                            app.exit(0);
                        }
                        _ => {}
                    });
                if let Some(icon) = app.default_window_icon().cloned() {
                    tray_builder = tray_builder.icon(icon);
                }
                tray_builder.build(app)?;

                let _ = app.global_shortcut().register(hud_hotkey);
                let _ = app.global_shortcut().register(mic_hotkey);

                let handle = app.handle().clone();
                let brain_bg = Arc::clone(&brain);
                let session_bg = Arc::clone(&session);
                let settings_bg = settings.clone();
                std::thread::spawn(move || match brain_bg.ensure(&settings_bg) {
                    Ok((_url, _tok, note)) => {
                        session_bg.set_status(&handle, AppStatus::Idle, note.unwrap_or_else(|| "Ready".into()));
                    }
                    Err(e) => {
                        session_bg.set_status(&handle, AppStatus::Error, e);
                    }
                });

                Ok(())
            })
            .invoke_handler(tauri::generate_handler![
                get_snapshot,
                save_settings,
                save_api_key,
                delete_api_key,
                list_windows,
                run_task,
                stop_task,
                toggle_voice,
                answer_confirm,
                hide_hud,
                open_workspace,
                launch_desktop_hud,
                check_screen_capture,
                check_microphone,
                open_microphone_settings,
                validate_api_key
            ])
            .build(tauri::generate_context!())
            .expect("failed to build Blow");

        app.run(|app, event| {
            if let RunEvent::Exit = event {
                let state = app.state::<AppState>();
                state.session.stop(&state.broker);
                state.brain.stop();
            }
        });
    }
}

#[cfg(windows)]
fn main() {
    desktop::run();
}

#[cfg(not(windows))]
fn main() {
    eprintln!("blow-app targets Windows only");
}
