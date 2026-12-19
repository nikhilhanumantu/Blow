use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use freefall_client_core::protocol::ConfirmRequest;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum AppStatus {
    #[default]
    Idle,
    Listening,
    Acting,
    Error,
}

impl AppStatus {
    pub fn as_label(self) -> &'static str {
        match self {
            AppStatus::Idle => "Idle",
            AppStatus::Listening => "Listening",
            AppStatus::Acting => "Acting",
            AppStatus::Error => "Error",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum MouseSpeed {
    Deliberate,
    #[default]
    Balanced,
    Fast,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "kebab-case")]
pub enum VoiceMode {
    /// Use Live full-duplex voice when a Live provider is configured, and
    /// automatically fall back to Push-to-Talk STT for standard planners.
    #[default]
    Auto,
    /// Always use Live full-duplex voice (Gemini Live / OpenAI Realtime).
    Live,
    /// Always use Push-to-Talk STT (`audio_in` + `input.audio.end`).
    PushToTalk,
}

pub fn is_live_spec(spec: &str) -> bool {
    let trimmed = spec.trim();
    trimmed.starts_with("gemini-live:")
        || trimmed.starts_with("openai-realtime:")
        || trimmed.starts_with("qwen-realtime:")
}

/// Returns the Live provider spec to use for `Ctrl+D`, or `None` when
/// `Ctrl+D` should fall back to Push-to-Talk STT.
pub fn resolved_live_provider(settings: &BlowSettings) -> Option<String> {
    match settings.voice_mode {
        VoiceMode::PushToTalk => None,
        VoiceMode::Auto => {
            let live = settings.live_provider.trim();
            if !live.is_empty() {
                Some(live.to_string())
            } else if is_live_spec(&settings.provider) {
                Some(settings.provider.trim().to_string())
            } else {
                None
            }
        }
        VoiceMode::Live => {
            let live = settings.live_provider.trim();
            if !live.is_empty() {
                Some(live.to_string())
            } else if is_live_spec(&settings.provider) {
                Some(settings.provider.trim().to_string())
            } else if settings.provider.trim().starts_with("openai:") {
                Some("openai-realtime:gpt-realtime-2.1".to_string())
            } else {
                Some("gemini-live:gemini-live-1".to_string())
            }
        }
    }
}

fn default_speak_replies() -> bool {
    true
}

fn default_hotkey() -> String {
    "ctrl+space".into()
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ProviderPreset {
    pub vendor: &'static str,
    pub label: &'static str,
    pub env_var: Option<&'static str>,
    pub default_model: &'static str,
    pub needs_key: bool,
}

pub const PROVIDERS: &[ProviderPreset] = &[
    ProviderPreset {
        vendor: "openrouter",
        label: "OpenRouter",
        env_var: Some("OPENROUTER_API_KEY"),
        default_model: "openrouter:anthropic/claude-haiku-5.5",
        needs_key: true,
    },
    ProviderPreset {
        vendor: "openai",
        label: "OpenAI",
        env_var: Some("OPENAI_API_KEY"),
        default_model: "openai:gpt-6-luna",
        needs_key: true,
    },
    ProviderPreset {
        vendor: "anthropic",
        label: "Anthropic",
        env_var: Some("ANTHROPIC_API_KEY"),
        default_model: "anthropic:claude-haiku-5-5",
        needs_key: true,
    },
    ProviderPreset {
        vendor: "gemini",
        label: "Google Gemini",
        env_var: Some("GEMINI_API_KEY"),
        default_model: "gemini:gemini-3.1-flash-lite",
        needs_key: true,
    },
    ProviderPreset {
        vendor: "deepseek",
        label: "DeepSeek",
        env_var: Some("DEEPSEEK_API_KEY"),
        default_model: "deepseek:deepseek-flash",
        needs_key: true,
    },
    ProviderPreset {
        vendor: "ollama",
        label: "Ollama (Local)",
        env_var: None,
        default_model: "ollama:qwen3-vl:8b",
        needs_key: false,
    },
    ProviderPreset {
        vendor: "demo",
        label: "Demo (Offline)",
        env_var: None,
        default_model: "fake:demo",
        needs_key: false,
    },
];

pub fn provider_preset(vendor: &str) -> Option<&'static ProviderPreset> {
    PROVIDERS.iter().find(|p| p.vendor.eq_ignore_ascii_case(vendor))
}

/// Non-secret user settings stored in `%APPDATA%\Blow\blow-settings.json`.
/// API keys are never written here; they live exclusively in Windows Credential Manager.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(default)]
pub struct BlowSettings {
    pub provider: String,
    pub decider: String,
    pub live_provider: String,
    pub voice_mode: VoiceMode,
    #[serde(default = "default_speak_replies")]
    pub speak_replies: bool,
    #[serde(default = "default_hotkey")]
    pub hotkey: String,
    pub drive_consent: bool,
    pub mouse_speed: MouseSpeed,
    pub onboarding_done: bool,
}

impl Default for BlowSettings {
    fn default() -> Self {
        Self {
            provider: "openrouter:anthropic/claude-haiku-5.5".into(),
            decider: "openai:gpt-6-luna".into(),
            live_provider: String::new(),
            voice_mode: VoiceMode::Auto,
            speak_replies: true,
            hotkey: default_hotkey(),
            drive_consent: false,
            mouse_speed: MouseSpeed::Balanced,
            onboarding_done: false,
        }
    }
}

pub fn data_dir() -> PathBuf {
    #[cfg(windows)]
    {
        if let Some(appdata) = std::env::var_os("APPDATA")
            && !appdata.is_empty()
        {
            return PathBuf::from(appdata).join("Blow");
        }
        if let Some(home) = std::env::var_os("USERPROFILE")
            && !home.is_empty()
        {
            return PathBuf::from(home).join("AppData").join("Roaming").join("Blow");
        }
    }
    if let Some(home) = std::env::var_os("HOME")
        && !home.is_empty()
    {
        return PathBuf::from(home).join(".blow");
    }
    std::env::temp_dir().join("Blow")
}

pub fn settings_path() -> PathBuf {
    data_dir().join("blow-settings.json")
}

pub fn load_settings_from(path: &Path) -> BlowSettings {
    std::fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default()
}

pub fn save_settings_to(path: &Path, settings: &BlowSettings) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("create settings dir: {e}"))?;
    }
    let json = serde_json::to_string_pretty(settings).map_err(|e| format!("serialize settings: {e}"))?;
    std::fs::write(path, json).map_err(|e| format!("write settings: {e}"))
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct RunningWindow {
    pub pid: u32,
    pub exe: String,
    pub title: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct PermissionCheck {
    pub ok: bool,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ApiKeyValidation {
    pub ok: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ConfirmPromptPayload {
    pub confirm_id: String,
    pub cmd_id: Option<String>,
    pub summary: String,
    pub countdown_s: f64,
}

impl From<&ConfirmRequest> for ConfirmPromptPayload {
    fn from(r: &ConfirmRequest) -> Self {
        Self {
            confirm_id: r.confirm_id.clone(),
            cmd_id: r.cmd_id.clone(),
            summary: r.summary.clone(),
            countdown_s: r.countdown_s,
        }
    }
}

/// Bridges synchronous `ConfirmPolicy::Ask` callbacks from the session thread
/// with async Allow/Deny replies from the Tauri Confirmation Pill window.
#[derive(Default, Clone)]
pub struct ConfirmBroker {
    pending: Arc<Mutex<HashMap<String, Sender<bool>>>>,
}

impl ConfirmBroker {
    pub fn new() -> Self {
        Self::default()
    }

    /// Registers a confirmation request, notifies the UI via `notify`, and
    /// blocks up to `timeout` waiting for `resolve()`. Defaults to `false` (Deny).
    pub fn ask<F>(&self, req: &ConfirmRequest, timeout: Duration, notify: F) -> bool
    where
        F: FnOnce(ConfirmPromptPayload),
    {
        let (tx, rx) = mpsc::channel();
        {
            let mut guard = self.pending.lock().unwrap_or_else(|e| e.into_inner());
            guard.insert(req.confirm_id.clone(), tx);
        }
        notify(ConfirmPromptPayload::from(req));
        let approved = rx.recv_timeout(timeout).unwrap_or(false);
        let mut guard = self.pending.lock().unwrap_or_else(|e| e.into_inner());
        guard.remove(&req.confirm_id);
        approved
    }

    pub fn resolve(&self, confirm_id: &str, approved: bool) -> bool {
        let tx = {
            let mut guard = self.pending.lock().unwrap_or_else(|e| e.into_inner());
            guard.remove(confirm_id)
        };
        match tx {
            Some(sender) => sender.send(approved).is_ok(),
            None => false,
        }
    }

    pub fn cancel_all(&self) {
        let senders: Vec<Sender<bool>> = {
            let mut guard = self.pending.lock().unwrap_or_else(|e| e.into_inner());
            guard.drain().map(|(_, tx)| tx).collect()
        };
        for tx in senders {
            let _ = tx.send(false);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn settings_roundtrip_stores_no_api_keys() {
        let dir = std::env::temp_dir().join(format!("blow-settings-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let path = dir.join("blow-settings.json");
        let s = BlowSettings {
            provider: "openai:gpt-6-luna".into(),
            decider: "openai:gpt-6-luna".into(),
            live_provider: "openai-realtime:gpt-realtime-2.1".into(),
            voice_mode: VoiceMode::Auto,
            speak_replies: true,
            hotkey: "ctrl+space".into(),
            drive_consent: true,
            mouse_speed: MouseSpeed::Fast,
            onboarding_done: true,
        };
        save_settings_to(&path, &s).unwrap();
        let raw = std::fs::read_to_string(&path).unwrap();
        assert!(!raw.contains("sk-"));
        assert!(!raw.contains("API_KEY"));
        assert_eq!(load_settings_from(&path), s);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn voice_mode_defaults_to_live_when_configured_and_falls_back_to_ptt() {
        let mut s = BlowSettings::default();
        // Auto + standard planner model -> Push-to-Talk fallback.
        assert_eq!(resolved_live_provider(&s), None);

        // Auto + explicit live provider -> Live full-duplex.
        s.live_provider = "gemini-live:gemini-live-1".into();
        assert_eq!(resolved_live_provider(&s).as_deref(), Some("gemini-live:gemini-live-1"));

        // Explicit Push-to-Talk overrides live_provider.
        s.voice_mode = VoiceMode::PushToTalk;
        assert_eq!(resolved_live_provider(&s), None);

        // Explicit Live with empty live_provider picks matching realtime backend.
        s.voice_mode = VoiceMode::Live;
        s.live_provider.clear();
        s.provider = "openai:gpt-6-luna".into();
        assert_eq!(
            resolved_live_provider(&s).as_deref(),
            Some("openai-realtime:gpt-realtime-2.1")
        );
        s.provider = "gemini:gemini-3.1-flash-lite".into();
        assert_eq!(resolved_live_provider(&s).as_deref(), Some("gemini-live:gemini-live-1"));
    }

    #[test]
    fn confirm_broker_resolves_allow_deny_and_cancel() {
        let broker = ConfirmBroker::new();
        let b1 = broker.clone();
        let req1 = ConfirmRequest {
            confirm_id: "c_allow".into(),
            cmd_id: Some("cmd_1".into()),
            summary: "press #1 (Send)".into(),
            countdown_s: 5.0,
        };
        let approved = broker.ask(&req1, Duration::from_secs(2), move |p| {
            assert_eq!(p.confirm_id, "c_allow");
            assert!(b1.resolve("c_allow", true));
        });
        assert!(approved);

        let b2 = broker.clone();
        let req2 = ConfirmRequest {
            confirm_id: "c_cancel".into(),
            cmd_id: None,
            summary: "delete item".into(),
            countdown_s: 5.0,
        };
        let denied = broker.ask(&req2, Duration::from_secs(2), move |_| {
            b2.cancel_all();
        });
        assert!(!denied);
    }

    #[test]
    fn confirm_broker_defaults_to_deny_on_timeout() {
        let broker = ConfirmBroker::new();
        let req = ConfirmRequest {
            confirm_id: "c_timeout".into(),
            cmd_id: None,
            summary: "timeout check".into(),
            countdown_s: 1.0,
        };
        assert!(!broker.ask(&req, Duration::from_millis(20), |_| {}));
    }
}
