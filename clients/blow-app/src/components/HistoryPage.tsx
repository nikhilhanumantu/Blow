import { useState } from "react";
import { Clock, RotateCcw, Search, Trash2 } from "lucide-react";
import { useBlowStore } from "../store/useBlowStore";

export function HistoryPage() {
  const history = useBlowStore((s) => s.history);
  const clearHistory = useBlowStore((s) => s.clearHistory);
  const setPrompt = useBlowStore((s) => s.setPrompt);
  const setMode = useBlowStore((s) => s.setMode);
  const setActiveTab = useBlowStore((s) => s.setActiveTab);
  const [query, setQuery] = useState("");

  const filtered = history.filter(
    (h) =>
      h.prompt.toLowerCase().includes(query.toLowerCase()) ||
      h.message.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3.5 overflow-y-auto blow-scroll p-3.5">
      <div className="glass-panel-strong flex flex-col gap-3 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-bold" style={{ color: "var(--text-primary)" }}>
              Task History
            </h1>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Review and replay previous instructions.
            </p>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={clearHistory}
              className="flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold hover:bg-rose-500/10"
              style={{ borderColor: "rgba(244,63,94,0.3)", color: "#e11d48" }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>

        <div className="blow-input-wrap flex items-center gap-2 rounded-xl px-3 py-2">
          <Search className="h-4 w-4 text-blue-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tasks..."
            className="flex-1 bg-transparent text-sm outline-none"
            style={{ color: "var(--text-primary)" }}
          />
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Clock className="h-10 w-10 text-blue-400/60" />
            <div className="mt-2 text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
              No tasks yet
            </div>
            <p className="mt-0.5 text-xs" style={{ color: "var(--text-muted)" }}>
              Run a task from Home to see its execution log here.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="glass-panel flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                    {item.prompt}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px]" style={{ color: "var(--text-muted)" }}>
                    <span className="rounded-full bg-blue-500/12 px-2 py-0.5 font-semibold text-blue-600 dark:text-cyan-300">
                      {item.mode}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-semibold ${
                        item.status === "completed"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : item.status === "error"
                            ? "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                            : item.status === "preview"
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                              : "bg-slate-500/15 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {item.status}
                    </span>
                    <span className="truncate">{item.message}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPrompt(item.prompt);
                    setMode(item.mode);
                    setActiveTab("home");
                  }}
                  title="Load into prompt"
                  className="flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold hover:bg-blue-500/10"
                  style={{ borderColor: "var(--glass-border)", color: "var(--blow-primary)" }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Replay
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
