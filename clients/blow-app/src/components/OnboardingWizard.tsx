import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { invoke } from "@tauri-apps/api/core";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  EyeOff,
  Keyboard,
  KeyRound,
  Loader2,
  Mic,
  Monitor,
  MousePointerClick,
  Radio,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { isTauriRuntime, useBlowStore } from "../store/useBlowStore";
import type { ApiKeyValidation, BlowSettings, PermissionCheck, Snapshot, VoiceMode } from "../types";

interface OnboardingWizardProps {
  open: boolean;
  onComplete: () => void;
}

interface ProviderOption {
  vendor: string;
  label: string;
  subtitle: string;
  defaultModel: string;
  needsKey: boolean;
  placeholder?: string;
}

const PROVIDER_OPTIONS: ProviderOption[] = [
  {
    vendor: "gemini",
    label: "Gemini",
    subtitle: "Fast multimodal & Live voice",
    defaultModel: "gemini:gemini-3.1-flash-lite",
    needsKey: true,
    placeholder: "AIza...",
  },
  {
    vendor: "openai",
    label: "OpenAI",
    subtitle: "GPT & Realtime voice",
    defaultModel: "openai:gpt-6-luna",
    needsKey: true,
    placeholder: "sk-...",
  },
  {
    vendor: "anthropic",
    label: "Anthropic",
    subtitle: "Claude desktop planning",
    defaultModel: "anthropic:claude-haiku-5-5",
    needsKey: true,
    placeholder: "sk-ant-...",
  },
  {
    vendor: "openrouter",
    label: "OpenRouter",
    subtitle: "One key for many models",
    defaultModel: "openrouter:anthropic/claude-haiku-5.5",
    needsKey: true,
    placeholder: "sk-or-...",
  },
  {
    vendor: "ollama",
    label: "Ollama",
    subtitle: "Local model on localhost:11434",
    defaultModel: "ollama:qwen3-vl:8b",
    needsKey: false,
  },
  {
    vendor: "demo",
    label: "Demo",
    subtitle: "Try offline with no API key",
    defaultModel: "fake:demo",
    needsKey: false,
  },
];

const STEPS = [
  { id: 0, title: "Welcome & Safety" },
  { id: 1, title: "Permissions" },
  { id: 2, title: "Model & Voice" },
  { id: 3, title: "Ready" },
];

export function OnboardingWizard({ open, onComplete }: OnboardingWizardProps) {
  const snapshot = useBlowStore((s) => s.snapshot);
  const setSnapshot = useBlowStore((s) => s.setSnapshot);
  const pushLog = useBlowStore((s) => s.pushLog);

  const [step, setStep] = useState(0);

  // Step 2: permissions
  const [screenCheck, setScreenCheck] = useState<PermissionCheck | null>(null);
  const [checkingScreen, setCheckingScreen] = useState(false);
  const [micCheck, setMicCheck] = useState<PermissionCheck | null>(null);
  const [checkingMic, setCheckingMic] = useState(false);
  const [driveConsent, setDriveConsent] = useState(false);

  // Step 3: model & voice
  const [vendor, setVendor] = useState("gemini");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [validatingKey, setValidatingKey] = useState(false);
  const [keyStatus, setKeyStatus] = useState<ApiKeyValidation | null>(null);
  const [voiceMode, setVoiceMode] = useState<VoiceMode>("live");
  const [speakReplies, setSpeakReplies] = useState(true);
  const [hotkey, setHotkey] = useState<"ctrl+space" | "ctrl+d">("ctrl+space");

  // Step 4: launching
  const [launching, setLaunching] = useState(false);
  const [launchError, setLaunchError] = useState<string | null>(null);

  useEffect(() => {
    if (!snapshot) return;
    setDriveConsent(snapshot.settings.drive_consent);
    const v = snapshot.settings.provider.split(":")[0];
    if (v === "fake" || v === "demo") {
      setVendor("demo");
    } else if (PROVIDER_OPTIONS.some((p) => p.vendor === v)) {
      setVendor(v);
    }
    if (snapshot.settings.voice_mode === "push-to-talk") {
      setVoiceMode("push-to-talk");
    } else {
      setVoiceMode("live");
    }
    setSpeakReplies(snapshot.settings.speak_replies ?? true);
    setHotkey(snapshot.settings.hotkey === "ctrl+d" ? "ctrl+d" : "ctrl+space");
  }, [snapshot]);

  const selectedProvider = useMemo(
    () => PROVIDER_OPTIONS.find((p) => p.vendor === vendor) ?? PROVIDER_OPTIONS[0],
    [vendor]
  );

  const savedKeyForVendor = useMemo(
    () => snapshot?.providers.find((p) => p.vendor === vendor)?.has_key ?? false,
    [snapshot, vendor]
  );

  const runScreenCheck = useCallback(async () => {
    setCheckingScreen(true);
    try {
      if (isTauriRuntime()) {
        const res = await invoke<PermissionCheck>("check_screen_capture");
        setScreenCheck(res);
      } else {
        setScreenCheck({ ok: true, detail: "Preview mode (desktop check runs in Windows app)" });
      }
    } catch (err) {
      setScreenCheck({ ok: false, detail: String(err) });
    } finally {
      setCheckingScreen(false);
    }
  }, []);

  const runMicCheck = useCallback(async () => {
    setCheckingMic(true);
    try {
      if (isTauriRuntime()) {
        const res = await invoke<PermissionCheck>("check_microphone");
        setMicCheck(res);
      } else {
        setMicCheck({ ok: true, detail: "Preview mode (WASAPI check runs in Windows app)" });
      }
    } catch (err) {
      setMicCheck({ ok: false, detail: String(err) });
    } finally {
      setCheckingMic(false);
    }
  }, []);

  useEffect(() => {
    if (open && step === 1) {
      if (!screenCheck && !checkingScreen) void runScreenCheck();
      if (!micCheck && !checkingMic) void runMicCheck();
    }
  }, [open, step, screenCheck, checkingScreen, micCheck, checkingMic, runScreenCheck, runMicCheck]);

  const handleOpenMicSettings = async () => {
    if (!isTauriRuntime()) return;
    try {
      await invoke("open_microphone_settings");
    } catch (err) {
      setMicCheck({ ok: false, detail: String(err) });
    }
  };

  const handleValidateAndSaveKey = async () => {
    setValidatingKey(true);
    setKeyStatus(null);
    try {
      if (!isTauriRuntime()) {
        setKeyStatus({ ok: true, message: "Preview mode: API key validation runs on Windows." });
        return;
      }
      const res = await invoke<ApiKeyValidation>("validate_api_key", {
        vendor: selectedProvider.vendor,
        apiKey: apiKeyInput,
      });
      setKeyStatus(res);
      if (res.ok && selectedProvider.needsKey && apiKeyInput.trim()) {
        const snap = await invoke<Snapshot>("save_api_key", {
          vendor: selectedProvider.vendor,
          apiKey: apiKeyInput,
        });
        setSnapshot(snap);
        setApiKeyInput("");
        setKeyStatus({ ok: true, message: `${res.message} · saved to Windows Credential Manager` });
      }
    } catch (err) {
      setKeyStatus({ ok: false, message: String(err) });
    } finally {
      setValidatingKey(false);
    }
  };

  const handleLaunchDesktop = async () => {
    setLaunching(true);
    setLaunchError(null);
    try {
      const liveProvider =
        voiceMode === "live"
          ? vendor === "openai"
            ? "openai-realtime:gpt-realtime-2.1"
            : vendor === "gemini"
              ? "gemini-live:gemini-live-1"
              : ""
          : "";

      const nextSettings: BlowSettings = {
        provider: selectedProvider.defaultModel,
        decider: snapshot?.settings.decider ?? "openai:gpt-6-luna",
        live_provider: liveProvider,
        voice_mode: voiceMode,
        speak_replies: speakReplies,
        hotkey,
        drive_consent: driveConsent,
        mouse_speed: snapshot?.settings.mouse_speed ?? "balanced",
        onboarding_done: true,
      };

      if (isTauriRuntime()) {
        if (selectedProvider.needsKey && apiKeyInput.trim()) {
          await invoke<Snapshot>("save_api_key", {
            vendor: selectedProvider.vendor,
            apiKey: apiKeyInput,
          });
          setApiKeyInput("");
        }
        const snap = await invoke<Snapshot>("save_settings", { settings: nextSettings });
        setSnapshot(snap);
        pushLog("info", "Onboarding complete. Launching Blow HUD on desktop.");
        onComplete();
        await invoke("launch_desktop_hud");
      } else {
        localStorage.setItem("blow-drive-consent", driveConsent ? "true" : "false");
        onComplete();
      }
    } catch (err) {
      setLaunchError(String(err));
    } finally {
      setLaunching(false);
    }
  };

  if (!open) return null;

  const canProceedKey =
    !selectedProvider.needsKey || savedKeyForVendor || apiKeyInput.trim().length > 0 || keyStatus?.ok === true;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md"
      style={{ background: "rgba(9, 21, 45, 0.42)" }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 8 }}
        transition={{ duration: 0.22 }}
        className="glass-panel-strong flex max-h-[92vh] w-full max-w-[680px] flex-col overflow-hidden rounded-3xl border shadow-2xl"
        style={{ borderColor: "var(--glass-border)" }}
      >
        {/* Header & Step Progress */}
        <div
          className="flex flex-col gap-3 border-b px-6 py-4"
          style={{ borderColor: "var(--divider)" }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src="/assets/icons/blow-app-icon.png"
                alt="Blow"
                className="h-9 w-9 rounded-xl object-contain shadow-sm"
              />
              <div>
                <h2 className="text-base font-bold leading-tight" style={{ color: "var(--text-primary)" }}>
                  Blow First-Run Setup
                </h2>
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  Step {step + 1} of {STEPS.length} · {STEPS[step].title}
                </p>
              </div>
            </div>
            <span
              className="rounded-full border px-2.5 py-1 text-[11px] font-semibold"
              style={{
                background: "var(--pill-bg)",
                borderColor: "var(--glass-border)",
                color: "var(--text-secondary)",
              }}
            >
              Windows Desktop
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {STEPS.map((s) => (
              <div
                key={s.id}
                className="h-1.5 rounded-full transition-all duration-300"
                style={{
                  background:
                    s.id <= step
                      ? "linear-gradient(90deg, #1f5df0, #38c9ec)"
                      : "rgba(120, 145, 195, 0.24)",
                }}
              />
            ))}
          </div>
        </div>

        {/* Step Body */}
        <div className="min-h-0 flex-1 overflow-y-auto blow-scroll px-6 py-5">
          <AnimatePresence mode="wait">
            {step === 0 && (
              <motion.div
                key="step-0"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.16 }}
                className="flex flex-col gap-4"
              >
                <div className="text-center">
                  <div className="mx-auto mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-500/12 text-blue-600 dark:text-cyan-300">
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <h3 className="text-xl font-bold" style={{ color: "var(--text-primary)" }}>
                    Welcome to Blow
                  </h3>
                  <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                    Blow lives quietly in your System Tray and pops up as a floating top-center HUD whenever
                    you want help across Windows.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  <div className="glass-panel flex items-start gap-3 rounded-2xl p-3.5">
                    <Monitor className="mt-0.5 h-5 w-5 shrink-0 text-blue-600 dark:text-cyan-400" />
                    <div>
                      <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                        What Blow Sees &amp; Controls
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                        Blow only captures your screen (or one app window in Private mode) during an active task.
                        Windows displays a yellow capture border around whatever is shared.
                      </p>
                    </div>
                  </div>

                  <div className="glass-panel flex items-start gap-3 rounded-2xl p-3.5">
                    <EyeOff className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-300" />
                    <div>
                      <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                        Password Pixel Masking
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                        Detected password inputs are painted solid black on-device before any screenshot is encoded
                        or sent to your chosen AI provider.
                      </p>
                    </div>
                  </div>

                  <div className="glass-panel flex items-start gap-3 rounded-2xl p-3.5 border-amber-400/45 bg-amber-500/8">
                    <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
                    <div>
                      <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                        Double-Esc Instant Kill Switch
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                        Press <strong>Esc twice</strong> anytime to instantly halt actions, release held keys,
                        and silence voice playback. API keys stay exclusively in Windows Credential Manager.
                      </p>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {step === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.16 }}
                className="flex flex-col gap-3"
              >
                <div>
                  <h3 className="text-lg font-bold" style={{ color: "var(--text-primary)" }}>
                    Windows Permissions Check
                  </h3>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    Verify screen capture, microphone access, and whether Blow may control your mouse and keyboard.
                  </p>
                </div>

                {/* Screen Capture */}
                <div className="glass-panel flex items-center justify-between gap-3 rounded-2xl p-3.5">
                  <div className="flex min-w-0 items-start gap-3">
                    <Monitor className="mt-0.5 h-5 w-5 shrink-0 text-blue-600 dark:text-cyan-400" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                        Screen Capture (Windows.Graphics.Capture)
                        {checkingScreen ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-500" />
                        ) : screenCheck?.ok ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                        ) : screenCheck ? (
                          <AlertCircle className="h-4 w-4 text-rose-500" />
                        ) : null}
                      </div>
                      <p className="mt-0.5 truncate text-xs" style={{ color: "var(--text-secondary)" }}>
                        {checkingScreen
                          ? "Checking WGC monitor access…"
                          : screenCheck?.detail ?? "Waiting to check…"}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void runScreenCheck()}
                    disabled={checkingScreen}
                    className="flex shrink-0 items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold hover:bg-blue-500/10 disabled:opacity-50"
                    style={{ borderColor: "var(--glass-border)", color: "var(--text-secondary)" }}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${checkingScreen ? "animate-spin" : ""}`} />
                    Retry
                  </button>
                </div>

                {/* Microphone */}
                <div className="glass-panel flex flex-col gap-2.5 rounded-2xl p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <Mic className="mt-0.5 h-5 w-5 shrink-0 text-cyan-600 dark:text-cyan-300" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                          Microphone (WASAPI)
                          {checkingMic ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-500" />
                          ) : micCheck?.ok ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                          ) : micCheck ? (
                            <AlertCircle className="h-4 w-4 text-rose-500" />
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
                          {checkingMic
                            ? "Opening default WASAPI input device…"
                            : micCheck?.detail ?? "Waiting to check…"}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void runMicCheck()}
                      disabled={checkingMic}
                      className="flex shrink-0 items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold hover:bg-blue-500/10 disabled:opacity-50"
                      style={{ borderColor: "var(--glass-border)", color: "var(--text-secondary)" }}
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${checkingMic ? "animate-spin" : ""}`} />
                      Retry
                    </button>
                  </div>
                  {micCheck && !micCheck.ok && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs">
                      <span style={{ color: "var(--text-secondary)" }}>
                        Enable microphone access for desktop apps in Windows Settings, then click Retry.
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleOpenMicSettings()}
                        className="flex shrink-0 items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 py-1 font-semibold text-amber-700 hover:bg-amber-500/30 dark:text-amber-200"
                      >
                        Open Settings
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Desktop Control (Drive Consent) */}
                <div className="glass-panel flex items-center justify-between gap-3 rounded-2xl p-3.5">
                  <div className="flex min-w-0 items-start gap-3">
                    <MousePointerClick className="mt-0.5 h-5 w-5 shrink-0 text-violet-600 dark:text-violet-300" />
                    <div>
                      <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                        Desktop Control (Drive Consent)
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                        Allow Blow to click, scroll, and type across Windows apps. You can leave this off to stay
                        in Dry-run/Guide mode and enable it later in Settings.
                      </p>
                    </div>
                  </div>
                  <label className="relative inline-flex shrink-0 cursor-pointer items-center">
                    <input
                      type="checkbox"
                      checked={driveConsent}
                      onChange={(e) => setDriveConsent(e.target.checked)}
                      className="peer sr-only"
                    />
                    <div className="h-6 w-11 rounded-full bg-slate-300 transition peer-checked:bg-blue-600 dark:bg-slate-600" />
                    <div className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
                  </label>
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.16 }}
                className="flex flex-col gap-4"
              >
                <div>
                  <h3 className="text-lg font-bold" style={{ color: "var(--text-primary)" }}>
                    Model &amp; Voice Setup
                  </h3>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    Choose your AI provider, store your API key securely in Windows Credential Manager, and pick a voice hotkey.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {PROVIDER_OPTIONS.map((p) => {
                    const active = vendor === p.vendor;
                    const hasSaved = snapshot?.providers.find((x) => x.vendor === p.vendor)?.has_key;
                    return (
                      <button
                        key={p.vendor}
                        type="button"
                        onClick={() => {
                          setVendor(p.vendor);
                          setKeyStatus(null);
                          setApiKeyInput("");
                        }}
                        className={`flex flex-col items-start rounded-2xl border p-3 text-left transition ${
                          active ? "ring-2 ring-blue-500/40" : "hover:bg-white/40 dark:hover:bg-white/5"
                        }`}
                        style={{
                          background: active ? "var(--surface-active)" : "var(--pill-bg)",
                          borderColor: active ? "var(--blow-primary)" : "var(--glass-border)",
                        }}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                            {p.label}
                          </span>
                          {p.needsKey && hasSaved && (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                          )}
                        </div>
                        <span className="mt-0.5 text-[11px] leading-snug" style={{ color: "var(--text-muted)" }}>
                          {p.subtitle}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Key / connectivity validation */}
                <div className="glass-panel flex flex-col gap-2 rounded-2xl p-3.5">
                  {selectedProvider.needsKey ? (
                    <>
                      <div className="flex items-center justify-between gap-2 text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                        <span className="flex items-center gap-1.5">
                          <KeyRound className="h-4 w-4 text-blue-600 dark:text-cyan-400" />
                          {selectedProvider.label} API Key
                        </span>
                        <span className="text-[11px] font-medium" style={{ color: savedKeyForVendor ? "#10b981" : "var(--text-muted)" }}>
                          {savedKeyForVendor ? "Saved in Credential Manager" : "Not saved yet"}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="password"
                          value={apiKeyInput}
                          onChange={(e) => setApiKeyInput(e.target.value)}
                          placeholder={
                            savedKeyForVendor
                              ? "Leave blank to validate saved key, or paste a new key"
                              : selectedProvider.placeholder ?? `Paste ${selectedProvider.label} API key...`
                          }
                          className="flex-1 rounded-xl border px-3 py-2 text-xs outline-none"
                          style={{
                            background: "var(--input-bg)",
                            borderColor: "var(--glass-border)",
                            color: "var(--text-primary)",
                          }}
                        />
                        <button
                          type="button"
                          disabled={validatingKey || (!apiKeyInput.trim() && !savedKeyForVendor)}
                          onClick={() => void handleValidateAndSaveKey()}
                          className="blow-gradient-btn flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-45"
                        >
                          {validatingKey ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                          Validate &amp; Save
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                        {selectedProvider.vendor === "demo"
                          ? "Offline Demo mode requires no API key."
                          : "Ollama runs locally at http://127.0.0.1:11434."}
                      </span>
                      {selectedProvider.vendor === "ollama" && (
                        <button
                          type="button"
                          disabled={validatingKey}
                          onClick={() => void handleValidateAndSaveKey()}
                          className="rounded-xl border px-3 py-1.5 text-xs font-semibold"
                          style={{ borderColor: "var(--glass-border)", color: "var(--text-secondary)" }}
                        >
                          {validatingKey ? "Checking…" : "Check Ollama"}
                        </button>
                      )}
                    </div>
                  )}

                  {keyStatus && (
                    <div
                      className={`flex items-center gap-1.5 text-xs font-medium ${
                        keyStatus.ok ? "text-emerald-600 dark:text-emerald-300" : "text-rose-600 dark:text-rose-300"
                      }`}
                    >
                      {keyStatus.ok ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      )}
                      {keyStatus.message}
                    </div>
                  )}
                </div>

                {/* Voice Mode & Hotkey */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="glass-panel flex flex-col gap-2 rounded-2xl p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                      <Radio className="h-4 w-4 text-cyan-600 dark:text-cyan-300" />
                      Voice Mode
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setVoiceMode("live")}
                        className="rounded-xl border px-2.5 py-2 text-xs font-semibold transition"
                        style={{
                          background: voiceMode === "live" ? "var(--surface-active)" : "transparent",
                          borderColor: voiceMode === "live" ? "var(--blow-primary)" : "var(--glass-border)",
                          color: "var(--text-primary)",
                        }}
                      >
                        Live Duplex
                      </button>
                      <button
                        type="button"
                        onClick={() => setVoiceMode("push-to-talk")}
                        className="rounded-xl border px-2.5 py-2 text-xs font-semibold transition"
                        style={{
                          background: voiceMode === "push-to-talk" ? "var(--surface-active)" : "transparent",
                          borderColor: voiceMode === "push-to-talk" ? "var(--blow-primary)" : "var(--glass-border)",
                          color: "var(--text-primary)",
                        }}
                      >
                        Push-to-Talk
                      </button>
                    </div>
                    <label className="mt-0.5 flex items-center gap-2 text-[11px]" style={{ color: "var(--text-secondary)" }}>
                      <input
                        type="checkbox"
                        checked={speakReplies}
                        onChange={(e) => setSpeakReplies(e.target.checked)}
                        className="h-3.5 w-3.5 accent-blue-600"
                      />
                      Speak Live replies aloud
                    </label>
                  </div>

                  <div className="glass-panel flex flex-col gap-2 rounded-2xl p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                      <Keyboard className="h-4 w-4 text-indigo-600 dark:text-indigo-300" />
                      Primary Hotkey
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setHotkey("ctrl+space")}
                        className="rounded-xl border px-2.5 py-2 text-xs font-semibold transition"
                        style={{
                          background: hotkey === "ctrl+space" ? "var(--surface-active)" : "transparent",
                          borderColor: hotkey === "ctrl+space" ? "var(--blow-primary)" : "var(--glass-border)",
                          color: "var(--text-primary)",
                        }}
                      >
                        Ctrl+Space
                      </button>
                      <button
                        type="button"
                        onClick={() => setHotkey("ctrl+d")}
                        className="rounded-xl border px-2.5 py-2 text-xs font-semibold transition"
                        style={{
                          background: hotkey === "ctrl+d" ? "var(--surface-active)" : "transparent",
                          borderColor: hotkey === "ctrl+d" ? "var(--blow-primary)" : "var(--glass-border)",
                          color: "var(--text-primary)",
                        }}
                      >
                        Ctrl+D
                      </button>
                    </div>
                    <p className="mt-0.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
                      Ctrl+Space toggles HUD · Ctrl+D toggles Mic
                    </p>
                  </div>
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.16 }}
                className="flex flex-col gap-4"
              >
                <div className="text-center">
                  <div className="mx-auto mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                    <Rocket className="h-6 w-6" />
                  </div>
                  <h3 className="text-xl font-bold" style={{ color: "var(--text-primary)" }}>
                    Ready — Launch on Desktop
                  </h3>
                  <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                    Clicking Launch saves your preferences, tucks this workspace into the System Tray, and opens
                    the floating top-center <strong>Blow HUD</strong>.
                  </p>
                </div>

                <div className="glass-panel grid grid-cols-2 gap-3 rounded-2xl p-4 text-xs">
                  <div>
                    <div className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                      Provider
                    </div>
                    <div className="mt-0.5 font-bold" style={{ color: "var(--text-primary)" }}>
                      {selectedProvider.label}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                      Voice &amp; Hotkey
                    </div>
                    <div className="mt-0.5 font-bold" style={{ color: "var(--text-primary)" }}>
                      {voiceMode === "live" ? "Live Duplex" : "Push-to-Talk"} ·{" "}
                      {hotkey === "ctrl+d" ? "Ctrl+D" : "Ctrl+Space"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                      Permissions
                    </div>
                    <div className="mt-0.5 font-bold" style={{ color: "var(--text-primary)" }}>
                      Screen: {screenCheck?.ok ? "Ready" : "Check later"} · Mic:{" "}
                      {micCheck?.ok ? "Ready" : "Check later"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                      Drive Control
                    </div>
                    <div className="mt-0.5 font-bold" style={{ color: "var(--text-primary)" }}>
                      {driveConsent ? "Allowed" : "Dry-run / Guide only"}
                    </div>
                  </div>
                </div>

                {launchError && (
                  <div className="flex items-center gap-2 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {launchError}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer Navigation */}
        <div
          className="flex items-center justify-between gap-2 border-t px-6 py-3.5"
          style={{ borderColor: "var(--divider)" }}
        >
          <button
            type="button"
            disabled={step === 0 || launching}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold disabled:opacity-35"
            style={{ borderColor: "var(--glass-border)", color: "var(--text-secondary)" }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              disabled={step === 2 && !canProceedKey}
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              className="blow-gradient-btn flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-45"
            >
              Continue
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={launching}
              onClick={() => void handleLaunchDesktop()}
              className="blow-gradient-btn flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {launching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Rocket className="h-3.5 w-3.5" />}
              Launch Blow on Desktop
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}
