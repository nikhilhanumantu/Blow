import { FormEvent, useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { LogicalSize } from "@tauri-apps/api/dpi";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import type {
  AppStatus,
  BlowSettings,
  ConfirmPromptPayload,
  InputMode,
  MouseSpeed,
  RunningWindow,
  Snapshot,
} from "./types";

const MODES: { id: InputMode; label: string }[] = [
  { id: "dry-run", label: "Dry-run" },
  { id: "background", label: "Background" },
  { id: "drive", label: "Drive" },
  { id: "guide", label: "Guide" },
];

function ConfirmPill() {
  const [req, setReq] = useState<ConfirmPromptPayload | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    const unlistenPromise = listen<ConfirmPromptPayload>("blow://confirm-request", (e) => {
      setReq(e.payload);
      setSecondsLeft(Math.max(1, Math.round(e.payload.countdown_s)));
    });
    return () => {
      void unlistenPromise.then((u) => u());
    };
  }, []);

  useEffect(() => {
    if (!req || secondsLeft <= 0) return;
    const t = window.setTimeout(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [req, secondsLeft]);

  const reply = async (approved: boolean) => {
    if (!req) return;
    await invoke("answer_confirm", { confirmId: req.confirm_id, approved });
    setReq(null);
  };

  return (
    <div className="pill-card">
      <div className="pill-inner">
        <div className="pill-title">
          Confirm Action {req ? `(${secondsLeft}s)` : ""}
        </div>
        <div className="pill-summary">
          {req?.summary ?? "Waiting for confirmation details…"}
        </div>
        <div className="pill-actions">
          <button type="button" className="stop-btn" onClick={() => void reply(false)}>
            Deny
          </button>
          <button type="button" className="run-btn" onClick={() => void reply(true)}>
            Allow
          </button>
        </div>
      </div>
    </div>
  );
}

function Hud() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [prompt, setPrompt] = useState("");
  const [mode, setMode] = useState<InputMode>("dry-run");
  const [targetApp, setTargetApp] = useState("");
  const [windows, setWindows] = useState<RunningWindow[]>([]);
  const [micActive, setMicActive] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [status, setStatus] = useState<AppStatus>("idle");
  const [statusText, setStatusText] = useState("Starting brain…");

  const [vendor, setVendor] = useState("openrouter");
  const [modelSpec, setModelSpec] = useState("openrouter:anthropic/claude-haiku-5.5");
  const [deciderSpec, setDeciderSpec] = useState("openai:gpt-6-luna");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [driveConsent, setDriveConsent] = useState(false);
  const [mouseSpeed, setMouseSpeed] = useState<MouseSpeed>("balanced");

  const syncFromSnapshot = (snap: Snapshot) => {
    setSnapshot(snap);
    setStatus(snap.status);
    setStatusText(snap.status_text);
    setModelSpec(snap.settings.provider);
    setDeciderSpec(snap.settings.decider);
    setDriveConsent(snap.settings.drive_consent);
    setMouseSpeed(snap.settings.mouse_speed);
    const v = snap.settings.provider.split(":")[0] || "openrouter";
    setVendor(v);
    if (!snap.settings.onboarding_done) {
      setShowSettings(true);
    }
  };

  useEffect(() => {
    void invoke<Snapshot>("get_snapshot").then(syncFromSnapshot);
    void invoke<RunningWindow[]>("list_windows").then((list) => {
      setWindows(list);
      if (list.length > 0) setTargetApp(list[0].exe);
    });

    const listeners = [
      listen<{ status: AppStatus; text: string }>("blow://status", (e) => {
        setStatus(e.payload.status);
        setStatusText(e.payload.text);
      }),
      listen<string>("blow://say", (e) => setStatusText(e.payload)),
      listen<{ ok: boolean; message: string }>("blow://task-done", (e) => {
        setStatus(e.payload.ok ? "idle" : "error");
        setStatusText(e.payload.message);
      }),
      listen("blow://open-settings", () => setShowSettings(true)),
      listen("blow://toggle-mic", () => {
        setMicActive((prev) => {
          const next = !prev;
          setStatus(next ? "listening" : "idle");
          setStatusText(next ? "Voice placeholder active (WASAPI in Milestone 4)" : "Ready");
          return next;
        });
      }),
    ];
    return () => {
      listeners.forEach((p) => void p.then((u) => u()));
    };
  }, []);

  useEffect(() => {
    const win = getCurrentWebviewWindow();
    const height = showSettings ? 440 : 118;
    void win.setSize(new LogicalSize(740, height));
  }, [showSettings]);

  const currentPreset = useMemo(
    () => snapshot?.providers.find((p) => p.vendor === vendor),
    [snapshot, vendor]
  );

  const refreshWindows = async () => {
    const list = await invoke<RunningWindow[]>("list_windows");
    setWindows(list);
    if (list.length > 0 && !list.some((w) => w.exe === targetApp)) {
      setTargetApp(list[0].exe);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    if (mode === "drive" && !driveConsent) {
      setShowSettings(true);
      setStatus("error");
      setStatusText("Enable Drive consent in Settings first");
      return;
    }
    try {
      await invoke("run_task", {
        prompt,
        mode,
        targetApp: mode === "background" ? targetApp : null,
        driveConsent,
      });
    } catch (err) {
      setStatus("error");
      setStatusText(String(err));
    }
  };

  const handleStop = async () => {
    await invoke("stop_task");
  };

  const handleSaveSettings = async () => {
    const next: BlowSettings = {
      provider: modelSpec,
      decider: deciderSpec,
      drive_consent: driveConsent,
      mouse_speed: mouseSpeed,
      onboarding_done: true,
    };
    const snap = await invoke<Snapshot>("save_settings", { settings: next });
    syncFromSnapshot(snap);
    setShowSettings(false);
  };

  const handleSaveKey = async () => {
    if (!apiKeyInput.trim()) return;
    const snap = await invoke<Snapshot>("save_api_key", { vendor, apiKey: apiKeyInput });
    setApiKeyInput("");
    syncFromSnapshot(snap);
  };

  const startDrag = () => {
    void getCurrentWebviewWindow().startDragging();
  };

  return (
    <div className="hud-shell">
      <div className="hud-card">
        <form className="hud-top" onSubmit={handleSubmit}>
          <div className="drag-grip" onMouseDown={startDrag} title="Drag HUD">
            B
          </div>
          <input
            className="prompt-input"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask Blow to do something… (Ctrl+Space to toggle)"
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                if (status === "acting") {
                  void handleStop();
                } else {
                  void invoke("hide_hud");
                }
              }
            }}
          />
          <button
            type="button"
            className={`icon-btn ${micActive ? "active" : ""}`}
            onClick={() => {
              const next = !micActive;
              setMicActive(next);
              setStatus(next ? "listening" : "idle");
              setStatusText(next ? "Voice placeholder active (WASAPI in Milestone 4)" : "Ready");
            }}
            title="Toggle Voice (Ctrl+D)"
          >
            Mic <span className="kbd">Ctrl+D</span>
          </button>
          <button type="submit" className="run-btn">
            Run
          </button>
          <button type="button" className="stop-btn" onClick={() => void handleStop()}>
            Stop
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setShowSettings((v) => !v)}
            title="Onboarding & Settings"
          >
            Settings
          </button>
        </form>

        <div className="hud-bar">
          <div className="mode-pills">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`mode-pill ${mode === m.id ? "selected" : ""}`}
                onClick={() => {
                  setMode(m.id);
                  if (m.id === "background") void refreshWindows();
                }}
              >
                {m.label}
              </button>
            ))}
            {mode === "background" && (
              <select
                className="target-select"
                value={targetApp}
                onChange={(e) => setTargetApp(e.target.value)}
              >
                {windows.length === 0 ? (
                  <option value="">No open apps found</option>
                ) : (
                  windows.map((w) => (
                    <option key={`${w.pid}-${w.exe}`} value={w.exe}>
                      {w.exe} — {w.title}
                    </option>
                  ))
                )}
              </select>
            )}
          </div>
          <div className="status-line" title={statusText}>
            <span className={`dot ${status}`} />
            <span>{statusText}</span>
          </div>
        </div>

        {showSettings && (
          <div className="settings-panel">
            <div className="settings-grid">
              <div className="field">
                <label>Provider</label>
                <select
                  value={vendor}
                  onChange={(e) => {
                    const nextVendor = e.target.value;
                    setVendor(nextVendor);
                    const preset = snapshot?.providers.find((p) => p.vendor === nextVendor);
                    if (preset) setModelSpec(preset.default_model);
                  }}
                >
                  {snapshot?.providers.map((p) => (
                    <option key={p.vendor} value={p.vendor}>
                      {p.label} {p.needs_key ? (p.has_key ? "(Key saved)" : "(No key)") : "(Local)"}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Planner Model Spec</label>
                <input value={modelSpec} onChange={(e) => setModelSpec(e.target.value)} />
              </div>
              <div className="field">
                <label>Safety Decider</label>
                <input value={deciderSpec} onChange={(e) => setDeciderSpec(e.target.value)} />
              </div>
              <div className="field">
                <label>Mouse Speed</label>
                <select value={mouseSpeed} onChange={(e) => setMouseSpeed(e.target.value as MouseSpeed)}>
                  <option value="deliberate">Deliberate</option>
                  <option value="balanced">Balanced</option>
                  <option value="fast">Fast</option>
                </select>
              </div>
            </div>

            {currentPreset?.needs_key && (
              <div className="field">
                <label>
                  API Key for {currentPreset.label} (stored in Windows Credential Manager —{" "}
                  {currentPreset.has_key ? "Currently Saved" : "Not Saved"})
                </label>
                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    style={{ flex: 1 }}
                    type="password"
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder={`Paste ${currentPreset.label} key…`}
                  />
                  <button type="button" className="action-btn" onClick={() => void handleSaveKey()}>
                    Save Key
                  </button>
                </div>
              </div>
            )}

            <div className="consent-box">
              <div className="consent-text">
                <strong>Drive Mode Disclosure:</strong> Drive mode sends real mouse and keyboard input
                to your desktop. Screenshots and accessibility text are sent to your chosen provider.
                Press <strong>Esc twice</strong> anytime to stop immediately.
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: 6, color: "#f8fafc", whiteSpace: "nowrap" }}>
                <input
                  type="checkbox"
                  checked={driveConsent}
                  onChange={(e) => setDriveConsent(e.target.checked)}
                />
                Allow Drive
              </label>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="action-btn" onClick={() => setShowSettings(false)}>
                Close
              </button>
              <button type="button" className="run-btn" onClick={() => void handleSaveSettings()}>
                Save &amp; Apply
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const label = getCurrentWebviewWindow().label;
  return label === "confirm" ? <ConfirmPill /> : <Hud />;
}
