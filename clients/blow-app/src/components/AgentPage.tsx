import { Terminal } from "lucide-react";
import { useBlowStore } from "../store/useBlowStore";
import { BlowMascot } from "./BlowMascot";
import { TaskExecutionPanel } from "./TaskExecutionPanel";

export function AgentPage({
  onCancel,
  onPauseToggle,
}: {
  onCancel: () => void;
  onPauseToggle: () => void;
}) {
  const mascotState = useBlowStore((s) => s.mascotState);
  const statusText = useBlowStore((s) => s.statusText);
  const logs = useBlowStore((s) => s.logs);
  const transcript = useBlowStore((s) => s.transcript);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3.5 overflow-y-auto blow-scroll p-3.5">
      <div className="glass-panel-strong flex flex-wrap items-center gap-5 rounded-2xl p-5">
        <BlowMascot state={mascotState} size="lg" showRing showAura />
        <div className="min-w-[200px] flex-1">
          <h1 className="text-xl font-bold" style={{ color: "var(--text-primary)" }}>
            BLOW Agent Console
          </h1>
          <p className="mt-1 text-sm" style={{ color: "var(--text-secondary)" }}>
            State: <strong className="capitalize">{mascotState}</strong> · {statusText}
          </p>
          {transcript?.text && (
            <div
              className="mt-2.5 rounded-xl border px-3 py-2 text-xs"
              style={{ background: "var(--pill-bg)", borderColor: "var(--glass-border)", color: "var(--text-primary)" }}
            >
              <strong>{transcript.role === "user" ? "You:" : "BLOW:"}</strong> {transcript.text}
            </div>
          )}
        </div>
      </div>

      <TaskExecutionPanel onCancel={onCancel} onPauseToggle={onPauseToggle} />

      <div className="glass-panel-strong flex flex-col gap-2.5 rounded-2xl p-4">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-blue-600 dark:text-cyan-400" />
          <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
            Live Session Log
          </h2>
        </div>
        {logs.length === 0 ? (
          <p className="py-6 text-center text-xs" style={{ color: "var(--text-muted)" }}>
            No session events yet. Run a task or press Ctrl+D to start voice.
          </p>
        ) : (
          <div className="flex max-h-[260px] flex-col gap-1.5 overflow-y-auto blow-scroll pr-1 font-mono text-xs">
            {logs.map((entry) => (
              <div
                key={entry.id}
                className="rounded-lg border px-2.5 py-1.5"
                style={{
                  background: entry.kind === "error" ? "rgba(244,63,94,0.1)" : "var(--pill-bg)",
                  borderColor: "var(--glass-border)",
                  color: entry.kind === "error" ? "#e11d48" : "var(--text-secondary)",
                }}
              >
                <span className="mr-2 opacity-60">[{entry.kind}]</span>
                <span>{entry.text}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
