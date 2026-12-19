import { useEffect, useState } from "react";
import { Minus, Square, X, Copy } from "lucide-react";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { isTauriRuntime, useBlowStore } from "../store/useBlowStore";

export function TitleBar() {
  const [maximized, setMaximized] = useState(false);
  const status = useBlowStore((s) => s.status);
  const statusText = useBlowStore((s) => s.statusText);
  const isPreviewMode = useBlowStore((s) => s.isPreviewMode);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    const win = getCurrentWebviewWindow();
    void win.isMaximized().then(setMaximized);
  }, []);

  const handleMinimize = () => {
    if (isTauriRuntime()) void getCurrentWebviewWindow().minimize();
  };

  const handleToggleMaximize = async () => {
    if (!isTauriRuntime()) return;
    const win = getCurrentWebviewWindow();
    await win.toggleMaximize();
    setMaximized(await win.isMaximized());
  };

  const handleClose = () => {
    if (isTauriRuntime()) void getCurrentWebviewWindow().close();
  };

  const startDrag = () => {
    if (isTauriRuntime()) void getCurrentWebviewWindow().startDragging();
  };

  const dotColor =
    status === "error"
      ? "bg-rose-500"
      : status === "listening"
        ? "bg-cyan-400 shadow-[0_0_8px_#16d9f5]"
        : status === "acting"
          ? "bg-blue-500 shadow-[0_0_8px_#287bff]"
          : "bg-emerald-500";

  return (
    <header
      className="flex h-10 shrink-0 select-none items-center justify-between border-b px-3"
      style={{
        borderColor: "var(--divider)",
        background: "rgba(255,255,255,0.08)",
      }}
    >
      <div
        className="flex h-full flex-1 items-center gap-2.5 cursor-move"
        data-tauri-drag-region
        onMouseDown={startDrag}
        onDoubleClick={() => void handleToggleMaximize()}
      >
        <img
          src="/assets/icons/blow-app-icon.png"
          alt="BLOW"
          className="h-5 w-5 rounded-md object-contain"
          draggable={false}
        />
        <span className="text-xs font-semibold tracking-wider" style={{ color: "var(--text-primary)" }}>
          BLOW
        </span>
        <span
          className="hidden items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium sm:inline-flex"
          style={{
            background: "var(--pill-bg)",
            borderColor: "var(--glass-border)",
            color: "var(--text-secondary)",
          }}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
          <span className="max-w-[260px] truncate">{statusText}</span>
        </span>
        {isPreviewMode && (
          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
            UI Preview
          </span>
        )}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={handleMinimize}
          aria-label="Minimize"
          className="flex h-7 w-8 items-center justify-center rounded-lg transition hover:bg-white/40 dark:hover:bg-white/10"
          style={{ color: "var(--text-secondary)" }}
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void handleToggleMaximize()}
          aria-label="Maximize"
          className="flex h-7 w-8 items-center justify-center rounded-lg transition hover:bg-white/40 dark:hover:bg-white/10"
          style={{ color: "var(--text-secondary)" }}
        >
          {maximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
        </button>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close"
          className="flex h-7 w-8 items-center justify-center rounded-lg transition hover:bg-rose-500 hover:text-white"
          style={{ color: "var(--text-secondary)" }}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}
