export type AppStatus = "idle" | "listening" | "acting" | "error";

export type MouseSpeed = "deliberate" | "balanced" | "fast";

export type InputMode = "dry-run" | "background" | "drive" | "guide";

export interface BlowSettings {
  provider: string;
  decider: string;
  drive_consent: boolean;
  mouse_speed: MouseSpeed;
  onboarding_done: boolean;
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
