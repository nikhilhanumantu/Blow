import { ChangeEvent, KeyboardEvent, useRef } from "react";
import { Mic, Paperclip, Send, Sparkles, X } from "lucide-react";
import { useBlowStore } from "../store/useBlowStore";

interface AIInputBarProps {
  onSubmit: () => void;
  onToggleVoice: () => void;
  placeholder?: string;
  compact?: boolean;
}

export function AIInputBar({
  onSubmit,
  onToggleVoice,
  placeholder = "Tell me what you want me to do...",
  compact = false,
}: AIInputBarProps) {
  const prompt = useBlowStore((s) => s.prompt);
  const setPrompt = useBlowStore((s) => s.setPrompt);
  const attachments = useBlowStore((s) => s.attachments);
  const addAttachments = useBlowStore((s) => s.addAttachments);
  const removeAttachment = useBlowStore((s) => s.removeAttachment);
  const voiceActive = useBlowStore((s) => s.voiceActive);
  const voiceKind = useBlowStore((s) => s.voiceKind);
  const status = useBlowStore((s) => s.status);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (prompt.trim()) onSubmit();
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files;
    if (!list) return;
    addAttachments(
      Array.from(list).map((f) => ({
        id: `${f.name}-${f.size}-${Date.now()}`,
        name: f.name,
        size: f.size,
        type: f.type || "file",
      }))
    );
    e.target.value = "";
  };

  return (
    <div className="w-full">
      {attachments.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5 px-2">
          {attachments.map((file) => (
            <span
              key={file.id}
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium"
              style={{
                background: "var(--pill-bg)",
                borderColor: "var(--glass-border)",
                color: "var(--text-secondary)",
              }}
            >
              <Paperclip className="h-3 w-3 text-blue-500" />
              <span className="max-w-[160px] truncate">{file.name}</span>
              <button
                type="button"
                onClick={() => removeAttachment(file.id)}
                className="rounded-full p-0.5 hover:bg-rose-500/15 hover:text-rose-500"
                aria-label={`Remove ${file.name}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className={`blow-input-wrap flex items-center gap-2 rounded-full ${compact ? "px-3 py-1.5" : "px-4 py-2"}`}>
        <Sparkles className="h-4.5 w-4.5 shrink-0 text-blue-600 dark:text-cyan-400" />
        <textarea
          rows={1}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="max-h-24 min-h-[28px] flex-1 resize-none bg-transparent py-1 text-sm outline-none placeholder:opacity-65"
          style={{ color: "var(--text-primary)" }}
        />

        <input ref={fileRef} type="file" multiple className="hidden" onChange={handleFileChange} />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          title="Attach files"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition hover:bg-blue-500/10"
          style={{ color: "var(--text-secondary)" }}
        >
          <Paperclip className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onToggleVoice}
          title="Toggle Live Voice / Push-to-Talk (Ctrl+D)"
          className={`flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition ${
            voiceActive
              ? "bg-cyan-500/20 text-cyan-700 ring-1 ring-cyan-400 dark:text-cyan-300"
              : "hover:bg-blue-500/10"
          }`}
          style={{ color: voiceActive ? undefined : "var(--text-secondary)" }}
        >
          <Mic className="h-4 w-4" />
          {voiceActive && (
            <span className="hidden sm:inline">{voiceKind === "live" ? "Live" : "PTT"}</span>
          )}
        </button>

        <button
          type="button"
          disabled={!prompt.trim() && status !== "acting"}
          onClick={onSubmit}
          title="Run task (Enter)"
          className="blow-gradient-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Send className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
