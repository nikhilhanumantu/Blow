import { create } from "zustand";
import type {
  ActivityStage,
  AppStatus,
  AttachmentItem,
  BlowSettings,
  ConfirmPromptPayload,
  InputMode,
  LiveTranscriptPayload,
  LogEntry,
  MascotState,
  NavTab,
  RunningWindow,
  Snapshot,
  TaskHistoryItem,
  ThemeMode,
  WorkflowStage,
} from "../types";

const THEME_KEY = "blow-theme";
const HISTORY_KEY = "blow-history";

function loadTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function loadHistory(): TaskHistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 100) : [];
  } catch {
    return [];
  }
}

function saveHistory(items: TaskHistoryItem[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 100)));
  } catch {
    // Ignore storage quota issues.
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function stageProgress(stage: WorkflowStage): number {
  switch (stage) {
    case "idle":
      return 0;
    case "thinking":
      return 22;
    case "planning":
      return 44;
    case "executing":
      return 72;
    case "completed":
      return 100;
  }
}

export function deriveStagesFromStatus(status: AppStatus, text: string): {
  mascotState: MascotState;
  workflowStage: WorkflowStage;
  activityStage: ActivityStage;
} {
  const lower = text.toLowerCase();
  if (status === "error") {
    return { mascotState: "error", workflowStage: "idle", activityStage: "idle" };
  }
  if (status === "listening") {
    return { mascotState: "thinking", workflowStage: "thinking", activityStage: "plan" };
  }
  if (status === "acting") {
    if (lower.includes("connect") || lower.includes("think") || lower.includes("analyz") || lower.includes("transcrib")) {
      return { mascotState: "thinking", workflowStage: "thinking", activityStage: "plan" };
    }
    if (lower.includes("plan") || lower.includes("tool") || lower.includes("select")) {
      return { mascotState: "planning", workflowStage: "planning", activityStage: "tools" };
    }
    if (lower.includes("verify") || lower.includes("confirm") || lower.includes("check")) {
      return { mascotState: "executing", workflowStage: "executing", activityStage: "verify" };
    }
    return { mascotState: "executing", workflowStage: "executing", activityStage: "execute" };
  }
  if (lower.includes("done") || lower.includes("completed") || lower.includes("finished")) {
    return { mascotState: "completed", workflowStage: "completed", activityStage: "done" };
  }
  if (lower.includes("paused")) {
    return { mascotState: "paused", workflowStage: "idle", activityStage: "idle" };
  }
  return { mascotState: "idle", workflowStage: "idle", activityStage: "idle" };
}

interface BlowStore {
  theme: ThemeMode;
  activeTab: NavTab;
  status: AppStatus;
  statusText: string;
  mascotState: MascotState;
  workflowStage: WorkflowStage;
  activityStage: ActivityStage;
  progress: number;
  isPaused: boolean;
  currentTask: string;
  prompt: string;
  mode: InputMode;
  targetApp: string;
  windows: RunningWindow[];
  attachments: AttachmentItem[];
  history: TaskHistoryItem[];
  logs: LogEntry[];
  snapshot: Snapshot | null;
  voiceActive: boolean;
  voiceKind: "live" | "ptt" | "none";
  transcript: LiveTranscriptPayload | null;
  activityNote: string | null;
  pendingConfirm: ConfirmPromptPayload | null;
  errorMessage: string | null;
  lastReply: string | null;
  isPreviewMode: boolean;
  bridgeConnected: boolean;

  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setActiveTab: (tab: NavTab) => void;
  setPrompt: (prompt: string) => void;
  setMode: (mode: InputMode) => void;
  setTargetApp: (target: string) => void;
  setWindows: (windows: RunningWindow[]) => void;
  addAttachments: (files: AttachmentItem[]) => void;
  removeAttachment: (id: string) => void;
  clearAttachments: () => void;
  setSnapshot: (snapshot: Snapshot) => void;
  applyStatus: (status: AppStatus, text: string) => void;
  setVoiceState: (active: boolean, kind: "live" | "ptt" | "none") => void;
  setTranscript: (t: LiveTranscriptPayload | null) => void;
  setActivityNote: (note: string | null) => void;
  setPendingConfirm: (req: ConfirmPromptPayload | null) => void;
  setLastReply: (reply: string | null) => void;
  setBridgeConnected: (connected: boolean, providerLabel?: string) => void;
  setMascotPreviewState: (state: MascotState) => void;
  setPaused: (paused: boolean) => void;
  beginTask: (prompt: string, mode: InputMode, targetApp: string | null, previewOnly?: boolean) => string;
  finishTask: (id: string | null, ok: boolean, message: string, stopped?: boolean) => void;
  pushLog: (kind: LogEntry["kind"], text: string) => void;
  resetNewTask: () => void;
  clearHistory: () => void;
  updateSettingsLocal: (settings: BlowSettings) => void;
}

const makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const useBlowStore = create<BlowStore>((set, get) => ({
  theme: loadTheme(),
  activeTab: "home",
  status: "idle",
  statusText: isTauriRuntime() ? "Starting brain…" : "Preview mode (desktop backend unavailable)",
  mascotState: "idle",
  workflowStage: "idle",
  activityStage: "idle",
  progress: 0,
  isPaused: false,
  currentTask: "",
  prompt: "",
  mode: "dry-run",
  targetApp: "",
  windows: [],
  attachments: [],
  history: loadHistory(),
  logs: [],
  snapshot: null,
  voiceActive: false,
  voiceKind: "none",
  transcript: null,
  activityNote: null,
  pendingConfirm: null,
  errorMessage: null,
  lastReply: null,
  isPreviewMode: !isTauriRuntime(),
  bridgeConnected: false,

  setTheme: (theme) => {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore storage failures.
    }
    document.documentElement.dataset.theme = theme;
    set({ theme });
  },

  toggleTheme: () => {
    const next: ThemeMode = get().theme === "light" ? "dark" : "light";
    get().setTheme(next);
  },

  setActiveTab: (activeTab) => set({ activeTab }),
  setPrompt: (prompt) => set({ prompt }),
  setMode: (mode) => set({ mode }),
  setTargetApp: (targetApp) => set({ targetApp }),
  setWindows: (windows) =>
    set((s) => ({
      windows,
      targetApp:
        windows.length > 0 && !windows.some((w) => w.exe === s.targetApp)
          ? windows[0].exe
          : s.targetApp,
    })),

  addAttachments: (files) =>
    set((s) => ({ attachments: [...s.attachments, ...files].slice(0, 12) })),
  removeAttachment: (id) =>
    set((s) => ({ attachments: s.attachments.filter((f) => f.id !== id) })),
  clearAttachments: () => set({ attachments: [] }),

  setSnapshot: (snapshot) => {
    const derived = deriveStagesFromStatus(snapshot.status, snapshot.status_text);
    set({
      snapshot,
      status: snapshot.status,
      statusText: snapshot.status_text,
      mascotState: derived.mascotState,
      workflowStage: derived.workflowStage,
      activityStage: derived.activityStage,
      progress: stageProgress(derived.workflowStage),
      errorMessage: snapshot.status === "error" ? snapshot.status_text : null,
    });
  },

  applyStatus: (status, text) => {
    const derived = deriveStagesFromStatus(status, text);
    set({
      status,
      statusText: text,
      mascotState: derived.mascotState,
      workflowStage: derived.workflowStage,
      activityStage: derived.activityStage,
      progress: stageProgress(derived.workflowStage),
      isPaused: derived.mascotState === "paused",
      errorMessage: status === "error" ? text : null,
    });
  },

  setVoiceState: (voiceActive, voiceKind) =>
    set((s) => ({
      voiceActive,
      voiceKind,
      activityNote: voiceActive ? s.activityNote : null,
    })),

  setTranscript: (transcript) => set({ transcript }),
  setActivityNote: (activityNote) => set({ activityNote }),
  setPendingConfirm: (pendingConfirm) => set({ pendingConfirm }),
  setLastReply: (lastReply) => set({ lastReply }),
  setBridgeConnected: (bridgeConnected, providerLabel) =>
    set((s) => ({
      bridgeConnected,
      isPreviewMode: !isTauriRuntime() && !bridgeConnected,
      statusText:
        bridgeConnected && s.status === "idle"
          ? providerLabel
            ? `Ready · ${providerLabel}`
            : "Ready · Gemini connected"
          : s.statusText,
    })),

  setMascotPreviewState: (mascotState) => {
    const wf: WorkflowStage =
      mascotState === "thinking"
        ? "thinking"
        : mascotState === "planning"
          ? "planning"
          : mascotState === "executing"
            ? "executing"
            : mascotState === "completed"
              ? "completed"
              : "idle";
    const act: ActivityStage =
      mascotState === "thinking"
        ? "plan"
        : mascotState === "planning"
          ? "tools"
          : mascotState === "executing"
            ? "execute"
            : mascotState === "completed"
              ? "done"
              : "idle";
    set({
      mascotState,
      workflowStage: wf,
      activityStage: act,
      progress: stageProgress(wf),
      isPaused: mascotState === "paused",
    });
  },

  setPaused: (paused) =>
    set((s) => ({
      isPaused: paused,
      mascotState: paused ? "paused" : s.status === "acting" ? "executing" : "idle",
      statusText: paused ? "Paused" : s.statusText === "Paused" ? "Ready" : s.statusText,
    })),

  beginTask: (prompt, mode, targetApp, previewOnly = false) => {
    const id = makeId();
    const item: TaskHistoryItem = {
      id,
      prompt,
      mode,
      targetApp,
      status: previewOnly ? "preview" : "running",
      message: previewOnly
        ? "Preview only — connect the Windows Tauri backend to run real actions."
        : "Starting…",
      timestamp: Date.now(),
    };
    const history = [item, ...get().history].slice(0, 100);
    saveHistory(history);
    set((s) => ({
      currentTask: prompt,
      status: previewOnly ? "idle" : "acting",
      statusText: previewOnly ? "Preview mode: task not sent to Windows" : "Connecting to brain…",
      mascotState: previewOnly ? "planning" : "thinking",
      workflowStage: previewOnly ? "planning" : "thinking",
      activityStage: previewOnly ? "plan" : "plan",
      progress: previewOnly ? stageProgress("planning") : stageProgress("thinking"),
      isPaused: false,
      errorMessage: null,
      lastReply: null,
      history,
      logs: [
        ...s.logs.slice(-199),
        { id: makeId(), time: Date.now(), kind: "user", text: prompt },
      ],
    }));
    return id;
  },

  finishTask: (id, ok, message, stopped = false) => {
    const nextHistory = get().history.map((item) => {
      if ((id && item.id === id) || (!id && item.status === "running")) {
        return {
          ...item,
          status: stopped ? ("stopped" as const) : ok ? ("completed" as const) : ("error" as const),
          message,
        };
      }
      return item;
    });
    saveHistory(nextHistory);
    set((s) => ({
      history: nextHistory,
      status: ok ? "idle" : "error",
      statusText: message,
      mascotState: stopped ? "paused" : ok ? "completed" : "error",
      workflowStage: stopped ? "idle" : ok ? "completed" : "idle",
      activityStage: stopped ? "idle" : ok ? "done" : "idle",
      progress: ok && !stopped ? 100 : 0,
      isPaused: stopped,
      errorMessage: ok ? null : message,
      lastReply: ok && !stopped && message && message !== "Done" ? message : s.lastReply,
      voiceActive: false,
      voiceKind: "none",
      activityNote: null,
      logs: [
        ...s.logs.slice(-199),
        { id: makeId(), time: Date.now(), kind: ok ? "info" : "error", text: message },
      ],
    }));
  },

  pushLog: (kind, text) =>
    set((s) => ({
      logs: [...s.logs.slice(-199), { id: makeId(), time: Date.now(), kind, text }],
    })),

  resetNewTask: () =>
    set({
      activeTab: "home",
      prompt: "",
      currentTask: "",
      attachments: [],
      errorMessage: null,
      lastReply: null,
      isPaused: false,
      mascotState: "idle",
      workflowStage: "idle",
      activityStage: "idle",
      progress: 0,
      statusText:
        isTauriRuntime() || get().bridgeConnected
          ? "Ready"
          : "Preview mode (desktop backend unavailable)",
      status: "idle",
    }),

  clearHistory: () => {
    saveHistory([]);
    set({ history: [] });
  },

  updateSettingsLocal: (settings) =>
    set((s) =>
      s.snapshot ? { snapshot: { ...s.snapshot, settings } } : {}
    ),
}));
