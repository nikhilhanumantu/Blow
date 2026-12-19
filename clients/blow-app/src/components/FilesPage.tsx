import { ChangeEvent, useRef } from "react";
import { FileText, FolderOpen, Sparkles, Upload, X } from "lucide-react";
import { useBlowStore } from "../store/useBlowStore";

export function FilesPage() {
  const attachments = useBlowStore((s) => s.attachments);
  const addAttachments = useBlowStore((s) => s.addAttachments);
  const removeAttachment = useBlowStore((s) => s.removeAttachment);
  const setPrompt = useBlowStore((s) => s.setPrompt);
  const setActiveTab = useBlowStore((s) => s.setActiveTab);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const onFiles = (e: ChangeEvent<HTMLInputElement>) => {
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
    <div className="flex min-w-0 flex-1 flex-col gap-3.5 overflow-y-auto blow-scroll p-3.5">
      <div className="glass-panel-strong flex flex-col gap-4 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-bold" style={{ color: "var(--text-primary)" }}>
              Files &amp; Attachments
            </h1>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Stage files to reference in your next BLOW task.
            </p>
          </div>
          <div className="flex gap-2">
            <input ref={inputRef} type="file" multiple className="hidden" onChange={onFiles} />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="blow-gradient-btn flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              <Upload className="h-3.5 w-3.5" />
              Add Files
            </button>
          </div>
        </div>

        {attachments.length === 0 ? (
          <div
            onClick={() => inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === "Enter" && inputRef.current?.click()}
            className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed py-14 text-center transition hover:border-blue-400"
            style={{ borderColor: "var(--divider)", background: "rgba(255,255,255,0.18)" }}
          >
            <FolderOpen className="h-10 w-10 text-blue-500/70" />
            <div className="mt-2 text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
              No files staged yet
            </div>
            <p className="mt-0.5 text-xs" style={{ color: "var(--text-muted)" }}>
              Click to select files to include in your next prompt.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {attachments.map((file) => (
              <div key={file.id} className="glass-panel flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <FileText className="h-4.5 w-4.5 shrink-0 text-blue-600 dark:text-cyan-400" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                      {file.name}
                    </div>
                    <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                      {(file.size / 1024).toFixed(1)} KB · {file.type}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPrompt(`Inspect and summarize ${file.name}`);
                      setActiveTab("home");
                    }}
                    className="flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold hover:bg-blue-500/10"
                    style={{ borderColor: "var(--glass-border)", color: "var(--blow-primary)" }}
                  >
                    <Sparkles className="h-3 w-3" />
                    Ask BLOW
                  </button>
                  <button
                    type="button"
                    onClick={() => removeAttachment(file.id)}
                    className="rounded-lg p-1.5 hover:bg-rose-500/15 hover:text-rose-500"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
