import { useEffect, useMemo, useState } from "react";
import { KeyRound, ShieldCheck, Save } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime, useBlowStore } from "../store/useBlowStore";
import type { BlowSettings, MouseSpeed, Snapshot, VoiceMode } from "../types";
import { ThemeToggle } from "./ThemeToggle";

export function SettingsPage() {
  const snapshot = useBlowStore((s) => s.snapshot);
  const setSnapshot = useBlowStore((s) => s.setSnapshot);
  const pushLog = useBlowStore((s) => s.pushLog);
  const setActiveTab = useBlowStore((s) => s.setActiveTab);

  const [vendor, setVendor] = useState("openrouter");
  const [modelSpec, setModelSpec] = useState("openrouter:anthropic/claude-haiku-5.5");
  const [deciderSpec, setDeciderSpec] = useState("openai:gpt-6-luna");
  const [liveProviderSpec, setLiveProviderSpec] = useState("");
  const [voiceMode, setVoiceMode] = useState<VoiceMode>("auto");
  const [speakReplies, setSpeakReplies] = useState(true);
  const [hotkey, setHotkey] = useState("ctrl+space");
  const [driveConsent, setDriveConsent] = useState(false);
  const [mouseSpeed, setMouseSpeed] = useState<MouseSpeed>("balanced");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!snapshot) return;
    setModelSpec(snapshot.settings.provider);
    setDeciderSpec(snapshot.settings.decider);
    setLiveProviderSpec(snapshot.settings.live_provider ?? "");
    setVoiceMode(snapshot.settings.voice_mode ?? "auto");
    setSpeakReplies(snapshot.settings.speak_replies ?? true);
    setHotkey(snapshot.settings.hotkey ?? "ctrl+space");
    setDriveConsent(snapshot.settings.drive_consent);
    setMouseSpeed(snapshot.settings.mouse_speed);
    setVendor(snapshot.settings.provider.split(":")[0] || "openrouter");
  }, [snapshot]);

  const currentPreset = useMemo(
    () => snapshot?.providers.find((p) => p.vendor === vendor),
    [snapshot, vendor]
  );

  const handleSaveSettings = async () => {
    const next: BlowSettings = {
      provider: modelSpec,
      decider: deciderSpec,
      live_provider: liveProviderSpec,
      voice_mode: voiceMode,
      speak_replies: speakReplies,
      hotkey,
      drive_consent: driveConsent,
      mouse_speed: mouseSpeed,
      onboarding_done: true,
    };
    if (isTauriRuntime()) {
      const snap = await invoke<Snapshot>("save_settings", { settings: next });
      setSnapshot(snap);
      pushLog("info", "Settings saved and brain restarting.");
      setSavedNotice("Settings saved & applied.");
    } else {
      localStorage.setItem("blow-drive-consent", driveConsent ? "true" : "false");
      setSavedNotice("Saved Drive consent for local web bridge.");
    }
    window.setTimeout(() => setSavedNotice(null), 3000);
  };

  const handleSaveKey = async () => {
    if (!apiKeyInput.trim() || !isTauriRuntime()) return;
    const snap = await invoke<Snapshot>("save_api_key", { vendor, apiKey: apiKeyInput });
    setApiKeyInput("");
    setSnapshot(snap);
    setSavedNotice(`Saved ${vendor} key in Windows Credential Manager.`);
    window.setTimeout(() => setSavedNotice(null), 3000);
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3.5 overflow-y-auto blow-scroll p-3.5">
      <div className="glass-panel-strong flex flex-col gap-5 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-bold" style={{ color: "var(--text-primary)" }}>
              Settings &amp; Onboarding
            </h1>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Configure models, voice mode, Credential Manager keys, theme, and Drive consent.
            </p>
          </div>
          <div className="w-40">
            <ThemeToggle />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
            Provider
            <select
              value={vendor}
              onChange={(e) => {
                const next = e.target.value;
                setVendor(next);
                const preset = snapshot?.providers.find((p) => p.vendor === next);
                if (preset) setModelSpec(preset.default_model);
              }}
              className="rounded-xl border px-3 py-2 text-sm outline-none"
              style={{ background: "var(--input-bg)", borderColor: "var(--glass-border)", color: "var(--text-primary)" }}
            >
              {(snapshot?.providers ?? [
                { vendor: "openrouter", label: "OpenRouter", needs_key: true, has_key: false, default_model: "" },
                { vendor: "openai", label: "OpenAI", needs_key: true, has_key: false, default_model: "" },
                { vendor: "gemini", label: "Google Gemini", needs_key: true, has_key: false, default_model: "" },
                { vendor: "anthropic", label: "Anthropic", needs_key: true, has_key: false, default_model: "" },
                { vendor: "ollama", label: "Ollama (Local)", needs_key: false, has_key: true, default_model: "" },
              ]).map((p) => (
                <option key={p.vendor} value={p.vendor}>
                  {p.label} {p.needs_key ? (p.has_key ? "(Key saved)" : "(No key)") : "(Local)"}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
            Planner Model Spec
            <input
              value={modelSpec}
              onChange={(e) => setModelSpec(e.target.value)}
              className="rounded-xl border px-3 py-2 text-sm outline-none"
              style={{ background: "var(--input-bg)", borderColor: "var(--glass-border)", color: "var(--text-primary)" }}
            />
          </label>

          <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
            Safety Decider
            <input
              value={deciderSpec}
              onChange={(e) => setDeciderSpec(e.target.value)}
              className="rounded-xl border px-3 py-2 text-sm outline-none"
              style={{ background: "var(--input-bg)", borderColor: "var(--glass-border)", color: "var(--text-primary)" }}
            />
          </label>

          <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
            Mouse Speed
            <select
              value={mouseSpeed}
              onChange={(e) => setMouseSpeed(e.target.value as MouseSpeed)}
              className="rounded-xl border px-3 py-2 text-sm outline-none"
              style={{ background: "var(--input-bg)", borderColor: "var(--glass-border)", color: "var(--text-primary)" }}
            >
              <option value="deliberate">Deliberate</option>
              <option value="balanced">Balanced</option>
              <option value="fast">Fast</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
            Voice Mode (Ctrl+D)
            <select
              value={voiceMode}
              onChange={(e) => setVoiceMode(e.target.value as VoiceMode)}
              className="rounded-xl border px-3 py-2 text-sm outline-none"
              style={{ background: "var(--input-bg)", borderColor: "var(--glass-border)", color: "var(--text-primary)" }}
            >
              <option value="auto">Auto (Live when configured, else Push-to-Talk)</option>
              <option value="live">Live Full-Duplex</option>
              <option value="push-to-talk">Push-to-Talk (STT)</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
            Live Provider Spec (optional)
            <input
              value={liveProviderSpec}
              onChange={(e) => setLiveProviderSpec(e.target.value)}
              placeholder="gemini-live:gemini-live-1 or openai-realtime:gpt-realtime-2.1"
              className="rounded-xl border px-3 py-2 text-sm outline-none"
              style={{ background: "var(--input-bg)", borderColor: "var(--glass-border)", color: "var(--text-primary)" }}
            />
          </label>
        </div>

        <label className="flex items-center gap-2 text-xs font-medium" style={{ color: "var(--text-primary)" }}>
          <input
            type="checkbox"
            checked={speakReplies}
            onChange={(e) => setSpeakReplies(e.target.checked)}
            className="h-4 w-4 accent-blue-600"
          />
          Speak Live replies aloud (flushes immediately on barge-in, Stop, or Esc twice)
        </label>

        {(!currentPreset || currentPreset.needs_key) && (
          <div className="glass-panel flex flex-col gap-2 rounded-xl p-3.5">
            <div className="flex items-center gap-2 text-xs font-bold" style={{ color: "var(--text-primary)" }}>
              <KeyRound className="h-4 w-4 text-blue-600 dark:text-cyan-400" />
              API Key for {currentPreset?.label ?? vendor} (Windows Credential Manager —{" "}
              {currentPreset?.has_key ? "Saved" : "Not saved"})
            </div>
            <div className="flex gap-2">
              <input
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={`Paste ${currentPreset?.label ?? vendor} API key...`}
                className="flex-1 rounded-xl border px-3 py-2 text-sm outline-none"
                style={{ background: "var(--input-bg)", borderColor: "var(--glass-border)", color: "var(--text-primary)" }}
              />
              <button
                type="button"
                disabled={!isTauriRuntime() || !apiKeyInput.trim()}
                onClick={() => void handleSaveKey()}
                className="blow-gradient-btn rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-45"
              >
                Save Key
              </button>
            </div>
          </div>
        )}

        <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-xl p-3.5 border-amber-400/45 bg-amber-500/8">
          <div className="flex min-w-0 flex-1 items-start gap-2.5 text-xs" style={{ color: "var(--text-secondary)" }}>
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
            <div>
              <strong style={{ color: "var(--text-primary)" }}>Drive Mode Disclosure:</strong>{" "}
              Drive mode sends real mouse and keyboard input to your Windows desktop. Screenshots and
              accessibility text are sent to your chosen provider. Press <strong>Esc twice</strong> anytime
              to stop immediately.
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold whitespace-nowrap" style={{ color: "var(--text-primary)" }}>
            <input
              type="checkbox"
              checked={driveConsent}
              onChange={(e) => setDriveConsent(e.target.checked)}
              className="h-4 w-4 accent-blue-600"
            />
            Allow Drive
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-emerald-600 dark:text-emerald-300">
            {savedNotice ?? ""}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("home")}
              className="rounded-xl border px-4 py-2 text-xs font-semibold"
              style={{ borderColor: "var(--glass-border)", color: "var(--text-secondary)" }}
            >
              Back to Home
            </button>
            <button
              type="button"
              onClick={() => void handleSaveSettings()}
              className="blow-gradient-btn flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
            >
              <Save className="h-3.5 w-3.5" />
              Save &amp; Apply
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
