export type AppStatus = "idle" | "listening" | "acting" | "error";

export type MouseSpeed = "deliberate" | "balanced" | "fast";

export type VoiceMode = "auto" | "live" | "push-to-talk";

export type InputMode = "dry-run" | "background" | "drive" | "guide";

export type NavTab = "home" | "agent" | "history" | "files" | "apps" | "settings";

export type ThemeMode = "light" | "dark";

export type MascotState =
  | "idle"
  | "thinking"
  | "planning"
  | "executing"
  | "completed"
  | "error"
  | "paused";

export type WorkflowStage = "idle" | "thinking" | "planning" | "executing" | "completed";

export type ActivityStage = "idle" | "plan" | "tools" | "execute" | "verify" | "done";

export interface BlowSettings {
  provider: string;
  decider: string;
  live_provider: string;
  voice_mode: VoiceMode;
  speak_replies: boolean;
  hotkey: string;
  drive_consent: boolean;
  mouse_speed: MouseSpeed;
  onboarding_done: boolean;
}

export interface PermissionCheck {
  ok: boolean;
  detail: string;
}

export interface ApiKeyValidation {
  ok: boolean;
  message: string;
}

export interface LiveTranscriptPayload {
  role: "user" | "agent";
  text: string;
  final?: boolean | null;
}

export interface LiveActivityPayload {
  who: "user" | "agent";
  active: boolean;
  interrupted?: boolean | null;
}

export interface VoiceModePayload {
  active: boolean;
  kind: "live" | "ptt" | "none";
  provider?: string | null;
}

export interface ProviderKeyStatus {
  vendor: string;
  label: string;
  default_model: string;
  needs_key: boolean;
  has_key: boolean;
}

export interface Snapshot {
  status: AppStatus;
  status_text: string;
  settings: BlowSettings;
  providers: ProviderKeyStatus[];
}

export interface RunningWindow {
  pid: number;
  exe: string;
  title: string;
}

export interface ConfirmPromptPayload {
  confirm_id: string;
  cmd_id?: string | null;
  summary: string;
  countdown_s: number;
}

export interface TaskHistoryItem {
  id: string;
  prompt: string;
  mode: InputMode;
  targetApp: string | null;
  status: "completed" | "error" | "stopped" | "running" | "preview";
  message: string;
  timestamp: number;
}

export interface AttachmentItem {
  id: string;
  name: string;
  size: number;
  type: string;
}

export interface LogEntry {
  id: string;
  time: number;
  kind: "info" | "say" | "error" | "user" | "agent";
  text: string;
}
