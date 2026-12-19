import { Activity, CheckCircle2, Cloud, Layers, Pause, Play, PlayCircle, Square } from "lucide-react";
import { useBlowStore } from "../store/useBlowStore";
import type { WorkflowStage } from "../types";
import { BlowMascot } from "./BlowMascot";
import { ProgressIndicator } from "./ProgressIndicator";

const WF_STEPS: { id: Exclude<WorkflowStage, "idle">; label: string; icon: typeof Cloud }[] = [
  { id: "thinking", label: "Thinking", icon: Cloud },
  { id: "planning", label: "Planning", icon: Layers },
  { id: "executing", label: "Executing", icon: PlayCircle },
  { id: "completed", label: "Completed", icon: CheckCircle2 },
];

const WF_ORDER: WorkflowStage[] = ["idle", "thinking", "planning", "executing", "completed"];

interface TaskExecutionPanelProps {
  onCancel: () => void;
  onPauseToggle: () => void;
}

export function TaskExecutionPanel({ onCancel, onPauseToggle }: TaskExecutionPanelProps) {
  const workflowStage = useBlowStore((s) => s.workflowStage);
  const mascotState = useBlowStore((s) => s.mascotState);
  const progress = useBlowStore((s) => s.progress);
  const currentTask = useBlowStore((s) => s.currentTask);
  const isPaused = useBlowStore((s) => s.isPaused);
  const status = useBlowStore((s) => s.status);
  const curIdx = WF_ORDER.indexOf(workflowStage);

  return (
    <section className="glass-panel-strong flex flex-col justify-between gap-3 rounded-2xl p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-blue-600 dark:text-cyan-400" />
          <h3 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
            Task Execution (Live)
          </h3>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onPauseToggle}
            disabled={status !== "acting" && !isPaused}
            title={isPaused ? "Resume" : "Pause"}
            className="flex h-7 w-7 items-center justify-center rounded-lg border transition hover:bg-blue-500/10 disabled:opacity-40"
            style={{ borderColor: "var(--glass-border)", color: "var(--text-secondary)" }}
          >
            {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onCancel}
            title="Cancel / Stop (Esc twice)"
            className="flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition hover:bg-rose-500/15"
            style={{ borderColor: "rgba(244,63,94,0.3)", color: "#e11d48" }}
          >
            <Square className="h-3 w-3" />
            Stop
          </button>
        </div>
      </div>

      <div className="flex items-center gap-4">
        {/* Glowing mascot orb */}
        <div
          className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 shadow-[0_0_24px_rgba(22,217,245,0.45)]"
          style={{
            borderColor: "rgba(22,217,245,0.75)",
            background: "radial-gradient(circle, rgba(22,217,245,0.28), rgba(40,123,255,0.35), rgba(134,98,255,0.4))",
          }}
        >
          <BlowMascot state={mascotState} size="sm" showAura={false} />
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          {/* Horizontal stages */}
          <div className="relative flex items-center justify-between gap-2">
            <div
              className="pointer-events-none absolute left-5 right-5 top-4 h-[2px]"
              style={{
                background: "linear-gradient(90deg, rgba(21,94,239,0.2), rgba(22,217,245,0.55), rgba(134,98,255,0.2))",
              }}
            />
            {WF_STEPS.map((step, i) => {
              const Icon = step.icon;
              const stepIdx = i + 1;
              const active = workflowStage === step.id;
              const done = curIdx > stepIdx;
              return (
                <div key={step.id} className="relative z-10 flex flex-col items-center gap-1">
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-full border transition-all ${
                      active
                        ? "blow-gradient-btn scale-110 ring-4 ring-cyan-400/25"
                        : done
                          ? "border-emerald-400 bg-emerald-500 text-white"
                          : "bg-white/85 text-blue-600 dark:bg-slate-900 dark:text-cyan-300"
                    }`}
                    style={!active && !done ? { borderColor: "var(--glass-border)" } : undefined}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <span
                    className={`text-[10px] ${active ? "font-bold" : "font-medium"}`}
                    style={{ color: active ? "var(--blow-primary)" : "var(--text-muted)" }}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>

          <ProgressIndicator value={progress} label="Live task progress" />
        </div>
      </div>

      {currentTask && (
        <div className="truncate text-[11px]" style={{ color: "var(--text-muted)" }}>
          Active task: <span style={{ color: "var(--text-primary)" }}>{currentTask}</span>
        </div>
      )}
    </section>
  );
}
