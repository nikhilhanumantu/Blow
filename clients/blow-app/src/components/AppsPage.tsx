import { AppWindow, RefreshCw, Target } from "lucide-react";
import { useBlowStore } from "../store/useBlowStore";

export function AppsPage({ onRefreshWindows }: { onRefreshWindows: () => void }) {
  const windows = useBlowStore((s) => s.windows);
  const targetApp = useBlowStore((s) => s.targetApp);
  const setTargetApp = useBlowStore((s) => s.setTargetApp);
  const setMode = useBlowStore((s) => s.setMode);
  const setActiveTab = useBlowStore((s) => s.setActiveTab);
  const isPreviewMode = useBlowStore((s) => s.isPreviewMode);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3.5 overflow-y-auto blow-scroll p-3.5">
      <div className="glass-panel-strong flex flex-col gap-4 rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-bold" style={{ color: "var(--text-primary)" }}>
              Running Windows Apps
            </h1>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Bind a window to control it privately in Background mode.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshWindows}
            className="blow-gradient-btn flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>

        {windows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <AppWindow className="h-10 w-10 text-blue-400/60" />
            <div className="mt-2 text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
              {isPreviewMode ? "Windows enumeration requires Tauri desktop" : "No running windows found"}
            </div>
            <p className="mt-0.5 text-xs" style={{ color: "var(--text-muted)" }}>
              {isPreviewMode
                ? "Run BLOW via Tauri on Windows to enumerate and target live application windows."
                : "Open an app and click Refresh."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {windows.map((w) => {
              const selected = w.exe === targetApp;
              return (
                <div
                  key={`${w.pid}-${w.exe}`}
                  className={`glass-panel flex items-center justify-between gap-3 rounded-xl p-3 ${
                    selected ? "ring-2 ring-cyan-400" : ""
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                      {w.exe}
                    </div>
                    <div className="truncate text-xs" style={{ color: "var(--text-muted)" }}>
                      {w.title} · PID {w.pid}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTargetApp(w.exe);
                      setMode("background");
                      setActiveTab("home");
                    }}
                    className="flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold hover:bg-blue-500/10"
                    style={{ borderColor: "var(--glass-border)", color: "var(--blow-primary)" }}
                  >
                    <Target className="h-3.5 w-3.5" />
                    Bind
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
