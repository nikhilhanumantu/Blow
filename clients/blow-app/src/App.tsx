import { useCallback, useEffect, useRef, useState } from "react";
import { MotionConfig } from "framer-motion";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { AppShell } from "./components/AppShell";
import { ApprovalDialog } from "./components/ApprovalDialog";
import { OnboardingWizard } from "./components/OnboardingWizard";
import { QuickHud } from "./components/QuickHud";
import { isTauriRuntime, useBlowStore } from "./store/useBlowStore";
import type {
  AppStatus,
  LiveActivityPayload,
  LiveTranscriptPayload,
  RunningWindow,
  Snapshot,
  VoiceModePayload,
} from "./types";

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read audio"));
    reader.readAsDataURL(blob);
  });
}

function speakReply(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || !text.trim()) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.04;
    utter.pitch = 1.0;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech synthesis errors on unsupported browsers.
  }
}

function stopSpeech() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore.
  }
}

function WorkspaceController() {
  const theme = useBlowStore((s) => s.theme);
  const setSnapshot = useBlowStore((s) => s.setSnapshot);
  const applyStatus = useBlowStore((s) => s.applyStatus);
  const setWindows = useBlowStore((s) => s.setWindows);
  const setVoiceState = useBlowStore((s) => s.setVoiceState);
  const setTranscript = useBlowStore((s) => s.setTranscript);
  const setActivityNote = useBlowStore((s) => s.setActivityNote);
  const setActiveTab = useBlowStore((s) => s.setActiveTab);
  const setLastReply = useBlowStore((s) => s.setLastReply);
  const setBridgeConnected = useBlowStore((s) => s.setBridgeConnected);
  const beginTask = useBlowStore((s) => s.beginTask);
  const finishTask = useBlowStore((s) => s.finishTask);
  const pushLog = useBlowStore((s) => s.pushLog);
  const setPaused = useBlowStore((s) => s.setPaused);

  const activeTaskIdRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      stopSpeech();
    };
  }, []);

  const refreshWindows = useCallback(async () => {
    if (isTauriRuntime()) {
      try {
        const list = await invoke<RunningWindow[]>("list_windows");
        setWindows(list);
      } catch {
        // Ignore enumeration errors while headless.
      }
      return;
    }
    try {
      const resp = await fetch("/api/windows");
      if (resp.ok) {
        const data = (await resp.json()) as { windows?: RunningWindow[] };
        if (Array.isArray(data.windows)) setWindows(data.windows);
      }
    } catch {
      // Bridge offline.
    }
  }, [setWindows]);

  const checkBridge = useCallback(async () => {
    if (isTauriRuntime()) return false;
    try {
      const resp = await fetch("/api/health");
      if (!resp.ok) {
        setBridgeConnected(false);
        return false;
      }
      const data = (await resp.json()) as { ok?: boolean; provider?: string };
      const ready = Boolean(data.ok);
      setBridgeConnected(ready, data.provider ?? "Gemini");
      if (ready) {
        void refreshWindows();
      }
      return ready;
    } catch {
      setBridgeConnected(false);
      return false;
    }
  }, [refreshWindows, setBridgeConnected]);

  const sendVoiceBlob = useCallback(
    async (blob: Blob, mimeType: string) => {
      const state = useBlowStore.getState();
      const taskId = beginTask("Voice command", state.mode, state.mode === "background" ? state.targetApp : null, false);
      activeTaskIdRef.current = taskId;
      applyStatus("acting", "Analyzing voice with Gemini…");
      setActivityNote("Processing speech…");

      try {
        const audio_b64 = await blobToBase64(blob);
        const controller = new AbortController();
        abortRef.current = controller;

        const resp = await fetch("/api/voice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            audio_b64,
            mime_type: mimeType,
            mode: state.mode,
            targetApp: state.mode === "background" ? state.targetApp : "",
            driveConsent: localStorage.getItem("blow-drive-consent") === "true",
          }),
        });
        const data = (await resp.json()) as {
          ok?: boolean;
          transcript?: string;
          reply?: string;
          error?: string;
        };
        if (!resp.ok || !data.ok) {
          throw new Error(data.error || `Voice error (${resp.status})`);
        }
        const transcriptText = (data.transcript || "").trim();
        const replyText = (data.reply || "").trim() || "Done.";
        if (transcriptText) {
          setTranscript({ role: "user", text: transcriptText, final: true });
          pushLog("user", transcriptText);
        }
        setTranscript({ role: "agent", text: replyText, final: true });
        pushLog("agent", replyText);
        setLastReply(replyText);
        finishTask(taskId, true, replyText);
        speakReply(replyText);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        const msg = err instanceof Error ? err.message : String(err);
        finishTask(taskId, false, msg);
      } finally {
        abortRef.current = null;
        activeTaskIdRef.current = null;
        setActivityNote(null);
      }
    },
    [applyStatus, beginTask, finishTask, pushLog, setActivityNote, setLastReply, setTranscript]
  );

  const handleToggleVoice = useCallback(async () => {
    const state = useBlowStore.getState();
    const driveConsent = state.snapshot?.settings.drive_consent ?? false;
    if (isTauriRuntime()) {
      if (state.mode === "drive" && !driveConsent) {
        state.setActiveTab("settings");
        state.applyStatus("error", "Enable Drive consent in Settings first");
        return;
      }
      try {
        const kind = await invoke<string>("toggle_voice", {
          mode: state.mode,
          targetApp: state.mode === "background" ? state.targetApp : null,
          driveConsent,
        });
        if (kind === "live" || kind === "ptt") {
          state.setVoiceState(true, kind);
        }
      } catch (err) {
        state.applyStatus("error", String(err));
        state.pushLog("error", String(err));
      }
      return;
    }

    // Web Bridge real microphone voice capture -> Gemini multimodal audio
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      state.setVoiceState(false, "none");
      mediaRecorderRef.current.stop();
      return;
    }

    stopSpeech();
    const ready = state.bridgeConnected || (await checkBridge());
    if (!ready) {
      state.setVoiceState(false, "none");
      state.applyStatus("error", "Local Gemini bridge is not running on port 8787");
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      state.applyStatus("error", "Microphone capture is not supported in this browser");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };
      recorder.onstop = () => {
        const finalMime = recorder.mimeType || "audio/webm";
        const blob = new Blob(audioChunksRef.current, { type: finalMime });
        audioChunksRef.current = [];
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        if (blob.size < 400) {
          applyStatus("idle", "No audio captured — try holding a bit longer");
          return;
        }
        void sendVoiceBlob(blob, finalMime);
      };

      recorder.start();
      state.setVoiceState(true, "ptt");
      state.setLastReply(null);
      state.applyStatus("listening", "Listening… click mic again to send");
      state.setActivityNote("Recording microphone");
    } catch (err) {
      const msg =
        err instanceof Error ? `Microphone error: ${err.message}` : "Microphone permission denied";
      state.setVoiceState(false, "none");
      state.applyStatus("error", msg);
      state.pushLog("error", msg);
    }
  }, [applyStatus, checkBridge, sendVoiceBlob]);

  const handleSubmit = useCallback(async () => {
    const state = useBlowStore.getState();
    const trimmed = state.prompt.trim();
    if (!trimmed) return;
    const driveConsent =
      state.snapshot?.settings.drive_consent ??
      (!isTauriRuntime() && localStorage.getItem("blow-drive-consent") === "true");

    if (isTauriRuntime()) {
      if (state.mode === "drive" && !driveConsent) {
        state.setActiveTab("settings");
        state.applyStatus("error", "Enable Drive consent in Settings first");
        return;
      }
      const taskId = beginTask(trimmed, state.mode, state.mode === "background" ? state.targetApp : null, false);
      activeTaskIdRef.current = taskId;
      try {
        await invoke("run_task", {
          prompt: trimmed,
          mode: state.mode,
          targetApp: state.mode === "background" ? state.targetApp : null,
          driveConsent,
        });
        state.setPrompt("");
      } catch (err) {
        finishTask(taskId, false, String(err));
        activeTaskIdRef.current = null;
      }
      return;
    }

    // Web Bridge -> Real Gemini agent call
    const ready = state.bridgeConnected || (await checkBridge());
    if (!ready) {
      beginTask(trimmed, state.mode, state.mode === "background" ? state.targetApp : null, true);
      state.applyStatus("error", "Local Gemini bridge is offline (start blow_web_bridge.py)");
      return;
    }

    stopSpeech();
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const taskId = beginTask(trimmed, state.mode, state.mode === "background" ? state.targetApp : null, false);
    activeTaskIdRef.current = taskId;
    state.setPrompt("");
    state.applyStatus("acting", "Thinking…");

    try {
      const historyPayload = state.logs
        .filter((l) => l.kind === "user" || l.kind === "agent")
        .slice(-6)
        .map((l) => ({ role: l.kind, text: l.text }));

      const stageTimer = window.setTimeout(() => {
        if (activeTaskIdRef.current === taskId) {
          applyStatus("acting", "Executing your task…");
        }
      }, 650);

      const resp = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: trimmed,
          mode: state.mode,
          targetApp: state.mode === "background" ? state.targetApp : "",
          driveConsent,
          history: historyPayload,
          attachments: state.attachments.map((a) => ({ name: a.name, type: a.type, size: a.size })),
        }),
      });
      window.clearTimeout(stageTimer);

      const data = (await resp.json()) as {
        ok?: boolean;
        reply?: string;
        action?: string | null;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || `Request failed (${resp.status})`);
      }

      const replyText = (data.reply || "").trim() || "Task completed.";
      pushLog("agent", replyText);
      setTranscript({ role: "agent", text: replyText, final: true });
      setLastReply(replyText);
      finishTask(taskId, true, replyText);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      const msg = err instanceof Error ? err.message : String(err);
      finishTask(taskId, false, msg);
    } finally {
      abortRef.current = null;
      activeTaskIdRef.current = null;
    }
  }, [applyStatus, beginTask, checkBridge, finishTask, pushLog, setLastReply, setTranscript]);

  const handleCancel = useCallback(async () => {
    stopSpeech();
    if (isTauriRuntime()) {
      await invoke("stop_task");
    } else {
      abortRef.current?.abort();
      abortRef.current = null;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
        mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        setVoiceState(false, "none");
      }
    }
    finishTask(activeTaskIdRef.current, true, "Task cancelled", true);
    activeTaskIdRef.current = null;
  }, [finishTask, setVoiceState]);

  const handlePauseToggle = useCallback(() => {
    const state = useBlowStore.getState();
    setPaused(!state.isPaused);
  }, [setPaused]);

  useEffect(() => {
    if (!isTauriRuntime()) {
      void checkBridge();
      const onKey = (e: globalThis.KeyboardEvent) => {
        if (e.ctrlKey && e.key.toLowerCase() === "d") {
          e.preventDefault();
          void handleToggleVoice();
        }
      };
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
    }

    void invoke<Snapshot>("get_snapshot").then((snap) => {
      setSnapshot(snap);
      if (!snap.settings.onboarding_done) {
        setShowOnboarding(true);
      }
    });
    void refreshWindows();

    const listeners = [
      listen<{ status: AppStatus; text: string }>("blow://status", (e) => {
        applyStatus(e.payload.status, e.payload.text);
      }),
      listen<string>("blow://say", (e) => {
        pushLog("say", e.payload);
        applyStatus("acting", e.payload);
      }),
      listen<string>("blow://log", (e) => {
        pushLog("info", e.payload);
      }),
      listen<{ ok: boolean; message: string }>("blow://task-done", (e) => {
        const stopped = e.payload.message.toLowerCase().includes("stopped");
        finishTask(activeTaskIdRef.current, e.payload.ok, e.payload.message, stopped);
        activeTaskIdRef.current = null;
      }),
      listen<VoiceModePayload>("blow://voice-mode", (e) => {
        setVoiceState(e.payload.active, e.payload.kind);
      }),
      listen<LiveTranscriptPayload>("blow://live-transcript", (e) => {
        setTranscript(e.payload);
        if (e.payload.final !== false && e.payload.text.trim()) {
          pushLog(e.payload.role === "user" ? "user" : "agent", e.payload.text);
        }
      }),
      listen<LiveActivityPayload>("blow://live-activity", (e) => {
        if (e.payload.interrupted) {
          setActivityNote("Interrupted");
        } else if (e.payload.active) {
          setActivityNote(e.payload.who === "user" ? "You are speaking" : "BLOW is speaking");
        } else {
          setActivityNote(null);
        }
      }),
      listen("blow://open-settings", () => setActiveTab("settings")),
      listen("blow://toggle-mic", () => {
        void handleToggleVoice();
      }),
    ];

    return () => {
      listeners.forEach((p) => void p.then((u) => u()));
    };
  }, [
    applyStatus,
    checkBridge,
    finishTask,
    handleToggleVoice,
    pushLog,
    refreshWindows,
    setActiveTab,
    setActivityNote,
    setSnapshot,
    setTranscript,
    setVoiceState,
  ]);

  return (
    <>
      <AppShell
        onSubmit={() => void handleSubmit()}
        onToggleVoice={() => void handleToggleVoice()}
        onCancel={() => void handleCancel()}
        onPauseToggle={handlePauseToggle}
        onRefreshWindows={() => void refreshWindows()}
      />
      <OnboardingWizard open={showOnboarding} onComplete={() => setShowOnboarding(false)} />
    </>
  );
}

export default function App() {
  const windowLabel = isTauriRuntime() ? getCurrentWebviewWindow().label : "main";

  return (
    <MotionConfig reducedMotion="user">
      {windowLabel === "confirm" ? (
        <ApprovalDialog />
      ) : windowLabel === "hud" ? (
        <QuickHud />
      ) : (
        <WorkspaceController />
      )}
    </MotionConfig>
  );
}
