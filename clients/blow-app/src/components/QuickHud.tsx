import { FormEvent, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { Maximize2, Mic, Send, Square } from "lucide-react";
import type { AppStatus, InputMode, LiveTranscriptPayload, VoiceModePayload } from "../types";
import { isTauriRuntime } from "../store/useBlowStore";

export function QuickHud() {
  const [prompt, setPrompt] = useState("");
  const [mode] = useState<InputMode>("dry-run");
  const [status, setStatus] = useState<AppStatus>("idle");
  const [statusText, setStatusText] = useState("Ready");
  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceKind, setVoiceKind] = useState<"live" | "ptt" | "none">("none");
  const [transcript, setTranscript] = useState<LiveTranscriptPayload | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    const listeners = [
      listen<{ status: AppStatus; text: string }>("blow://status", (e) => {
        setStatus(e.payload.status);
        setStatusText(e.payload.text);
      }),
      listen<VoiceModePayload>("blow://voice-mode", (e) => {
        setVoiceActive(e.payload.active);
        setVoiceKind(e.payload.kind);
      }),
      listen<LiveTranscriptPayload>("blow://live-transcript", (e) => {
        setTranscript(e.payload);
      }),
      listen("blow://toggle-mic", () => {
        void invoke("toggle_voice", { mode, targetApp: null, driveConsent: false });
      }),
    ];
    return () => {
      listeners.forEach((p) => void p.then((u) => u()));
    };
  }, [mode]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || !isTauriRuntime()) return;
    try {
      await invoke("run_task", {
        prompt,
        mode,
        targetApp: null,
        driveConsent: false,
      });
      setPrompt("");
    } catch (err) {
      setStatus("error");
      setStatusText(String(err));
    }
  };

  const handleOpenWorkspace = async () => {
    if (isTauriRuntime()) {
      await invoke("open_workspace");
      await invoke("hide_hud");
    }
  };

  return (
    <div className="hud-shell">
      <div className="hud-card flex flex-col justify-between px-3.5 py-2.5">
        <form onSubmit={(e) => void handleSubmit(e)} className="flex items-center gap-2">
          <div
            onMouseDown={() => isTauriRuntime() && void getCurrentWebviewWindow().startDragging()}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl cursor-move"
            title="Drag HUD"
          >
            <img src="/assets/icons/blow-app-icon.png" alt="BLOW" className="h-7 w-7 rounded-lg object-contain" />
          </div>
          <input
            ref={inputRef}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && isTauriRuntime()) {
                if (status === "acting" || status === "listening") {
                  void invoke("stop_task");
                } else {
                  void invoke("hide_hud");
                }
              }
            }}
            placeholder="Tell BLOW what to do... (Ctrl+Space)"
            className="flex-1 rounded-full border px-3.5 py-1.5 text-sm outline-none"
            style={{
              background: "var(--input-bg)",
              borderColor: "var(--glass-border)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="button"
            onClick={() => isTauriRuntime() && void invoke("toggle_voice", { mode, targetApp: null, driveConsent: false })}
            title="Voice (Ctrl+D)"
            className={`flex h-8 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold ${
              voiceActive ? "border-cyan-400 bg-cyan-500/20 text-cyan-700" : ""
            }`}
            style={{ borderColor: voiceActive ? undefined : "var(--glass-border)", color: voiceActive ? undefined : "var(--text-secondary)" }}
          >
            <Mic className="h-3.5 w-3.5" />
            {voiceActive ? (voiceKind === "live" ? "Live" : "PTT") : ""}
          </button>
          <button type="submit" className="blow-gradient-btn flex h-8 w-8 items-center justify-center rounded-full" title="Run">
            <Send className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => isTauriRuntime() && void invoke("stop_task")}
            className="flex h-8 w-8 items-center justify-center rounded-full border text-rose-500 hover:bg-rose-500/10"
            style={{ borderColor: "rgba(244,63,94,0.35)" }}
            title="Stop"
          >
            <Square className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void handleOpenWorkspace()}
            className="flex h-8 w-8 items-center justify-center rounded-full border hover:bg-blue-500/10"
            style={{ borderColor: "var(--glass-border)", color: "var(--text-secondary)" }}
            title="Open Full Workspace"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </form>

        <div className="flex items-center justify-between gap-2 px-1 text-[11px]" style={{ color: "var(--text-muted)" }}>
          <span className="truncate">
            {transcript?.text
              ? `${transcript.role === "user" ? "You" : "BLOW"}: ${transcript.text}`
              : statusText}
          </span>
          <span className="shrink-0 font-semibold uppercase tracking-wide">{mode}</span>
        </div>
      </div>
    </div>
  );
}
