import { useCallback, useEffect, useRef } from "react";
import { MotionConfig } from "framer-motion";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { AppShell } from "./components/AppShell";
import { ApprovalDialog } from "./components/ApprovalDialog";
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

function WorkspaceController() {
  const theme = useBlowStore((s) => s.theme);
  const setSnapshot = useBlowStore((s) => s.setSnapshot);
  const applyStatus = useBlowStore((s) => s.applyStatus);
  const setWindows = useBlowStore((s) => s.setWindows);
  const setVoiceState = useBlowStore((s) => s.setVoiceState);
  const setTranscript = useBlowStore((s) => s.setTranscript);
  const setActivityNote = useBlowStore((s) => s.setActivityNote);
  const setActiveTab = useBlowStore((s) => s.setActiveTab);
  const beginTask = useBlowStore((s) => s.beginTask);
  const finishTask = useBlowStore((s) => s.finishTask);
  const pushLog = useBlowStore((s) => s.pushLog);
  const setPaused = useBlowStore((s) => s.setPaused);

  const activeTaskIdRef = useRef<string | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const refreshWindows = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      const list = await invoke<RunningWindow[]>("list_windows");
      setWindows(list);
    } catch {
      // Ignore enumeration errors while headless.
    }
  }, [setWindows]);

  const handleToggleVoice = useCallback(async () => {
    const state = useBlowStore.getState();
    const driveConsent = state.snapshot?.settings.drive_consent ?? false;
    if (state.mode === "drive" && !driveConsent) {
      state.setActiveTab("settings");
      state.applyStatus("error", "Enable Drive consent in Settings first");
      return;
    }
    if (!isTauriRuntime()) {
      const next = !state.voiceActive;
      state.setVoiceState(next, next ? "live" : "none");
      state.applyStatus(
        next ? "listening" : "idle",
        next ? "Preview mode: microphone requires Windows Tauri app" : "Preview mode ready"
      );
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
  }, []);

  const handleSubmit = useCallback(async () => {
    const state = useBlowStore.getState();
    const trimmed = state.prompt.trim();
    if (!trimmed) return;
    const driveConsent = state.snapshot?.settings.drive_consent ?? false;

    if (state.mode === "drive" && !driveConsent) {
      state.setActiveTab("settings");
      state.applyStatus("error", "Enable Drive consent in Settings first");
      return;
    }

    if (!isTauriRuntime()) {
      beginTask(trimmed, state.mode, state.mode === "background" ? state.targetApp : null, true);
      state.setPrompt("");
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
  }, [beginTask, finishTask]);

  const handleCancel = useCallback(async () => {
    if (isTauriRuntime()) {
      await invoke("stop_task");
    }
    finishTask(activeTaskIdRef.current, true, "Task cancelled", true);
    activeTaskIdRef.current = null;
  }, [finishTask]);

  const handlePauseToggle = useCallback(() => {
    const state = useBlowStore.getState();
    setPaused(!state.isPaused);
  }, [setPaused]);

  useEffect(() => {
    if (!isTauriRuntime()) return;

    void invoke<Snapshot>("get_snapshot").then((snap) => {
      setSnapshot(snap);
      if (!snap.settings.onboarding_done) {
        setActiveTab("settings");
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
    <AppShell
      onSubmit={() => void handleSubmit()}
      onToggleVoice={() => void handleToggleVoice()}
      onCancel={() => void handleCancel()}
      onPauseToggle={handlePauseToggle}
      onRefreshWindows={() => void refreshWindows()}
    />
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
