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
      ? "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.8)]"
      : status === "listening"
        ? "bg-cyan-400 shadow-[0_0_10px_#0fd9f5]"
        : status === "acting"
          ? "bg-blue-500 shadow-[0_0_10px_#2578ff]"
          : "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.75)]";

  return (
    <header
      className="flex h-10 shrink-0 select-none items-center justify-between border-b px-3 backdrop-blur-xl"
      style={{
        borderColor: "var(--divider)",
        background: "var(--titlebar-bg)",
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
          className="h-5 w-5 rounded-md object-contain shadow-sm"
          draggable={false}
        />
        <span className="text-xs font-extrabold tracking-wider" style={{ color: "var(--text-primary)" }}>
          BLOW
        </span>
        <span
          className="hidden items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-md sm:inline-flex"
          style={{
            background: "var(--pill-bg)",
            borderColor: "var(--glass-border)",
            color: "var(--text-primary)",
          }}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
          <span className="max-w-[260px] truncate">{statusText}</span>
        </span>
        {isPreviewMode && (
          <span className="rounded-full border border-amber-400/50 bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-900 backdrop-blur-md dark:text-amber-200">
            UI Preview
          </span>
        )}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={handleMinimize}
          aria-label="Minimize"
          className="flex h-7 w-8 items-center justify-center rounded-lg transition hover:bg-white/55 dark:hover:bg-white/15"
          style={{ color: "var(--text-primary)" }}
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void handleToggleMaximize()}
          aria-label="Maximize"
          className="flex h-7 w-8 items-center justify-center rounded-lg transition hover:bg-white/55 dark:hover:bg-white/15"
          style={{ color: "var(--text-primary)" }}
        >
          {maximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
        </button>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close"
          className="flex h-7 w-8 items-center justify-center rounded-lg transition hover:bg-rose-500 hover:text-white"
          style={{ color: "var(--text-primary)" }}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}
