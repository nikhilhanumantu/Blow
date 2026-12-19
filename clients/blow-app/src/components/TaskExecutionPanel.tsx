import { motion } from "framer-motion";
import { Activity, Check, CheckCircle2, Cloud, Layers, Pause, Play, PlayCircle, Square } from "lucide-react";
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

  // Tie luminous connector line fill directly to actual workflowStage index (0% -> 33% -> 66% -> 100%)
  const lineFillPercent =
    curIdx <= 1 ? 0 : Math.min(100, ((curIdx - 1) / (WF_STEPS.length - 1)) * 100);

  return (
    <section className="glass-panel-strong flex h-full flex-col justify-between gap-3.5 rounded-2xl p-4">
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-cyan-400 text-white shadow-[0_4px_12px_rgba(37,120,255,0.4)]">
            <Activity className="h-3.5 w-3.5" />
          </div>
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
            className="flex h-7 w-7 items-center justify-center rounded-lg border backdrop-blur-md transition hover:bg-white/60 disabled:opacity-40 dark:hover:bg-white/15"
            style={{
              background: "var(--pill-bg)",
              borderColor: "var(--glass-border)",
              color: "var(--text-primary)",
            }}
          >
            {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onCancel}
            title="Cancel / Stop (Esc twice)"
            className="flex h-7 items-center gap-1 rounded-lg border bg-rose-500/12 px-2.5 text-[11px] font-bold text-rose-700 backdrop-blur-md transition hover:bg-rose-500/22 dark:text-rose-300"
            style={{ borderColor: "rgba(244,63,94,0.38)" }}
          >
            <Square className="h-3 w-3 fill-current" />
            Stop
          </button>
        </div>
      </div>

      <div className="relative z-10 flex items-center gap-4">
        {/* Glowing mascot energy orb */}
        <div
          className="relative flex h-[74px] w-[74px] shrink-0 items-center justify-center rounded-full border-2 border-cyan-300/90 shadow-[0_0_28px_rgba(15,217,245,0.55),0_10px_24px_rgba(37,120,255,0.35)]"
          style={{
            background:
              "radial-gradient(circle at 30% 25%, rgba(255,255,255,0.5) 0%, rgba(15,217,245,0.45) 36%, rgba(37,120,255,0.55) 72%, rgba(124,92,255,0.62) 100%)",
          }}
        >
          <BlowMascot state={mascotState} size="sm" showAura={false} />
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-3.5">
          {/* Luminous horizontal workflow timeline */}
          <div className="relative flex items-center justify-between gap-2">
            {/* Base track */}
            <div className="pointer-events-none absolute left-5 right-5 top-[17px] h-[3px] overflow-hidden rounded-full bg-blue-900/15 dark:bg-white/15">
              {/* Filled luminous progress track tied directly to workflowStage */}
              <motion.div
                className="animate-blow-progress h-full rounded-full shadow-[0_0_12px_rgba(15,217,245,0.9)]"
                initial={false}
                animate={{ width: `${lineFillPercent}%` }}
                transition={{ type: "spring", stiffness: 120, damping: 20 }}
              />
            </div>

            {WF_STEPS.map((step, i) => {
              const Icon = step.icon;
              const stepIdx = i + 1;
              const active = workflowStage === step.id;
              const done = curIdx > stepIdx || (workflowStage === "completed" && step.id === "completed");
              return (
                <div key={step.id} className="relative z-10 flex flex-col items-center gap-1.5">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition-all duration-300 ${
                      active
                        ? "blow-gradient-btn scale-110 border-cyan-200 ring-4 ring-cyan-400/35 shadow-[0_0_22px_rgba(15,217,245,0.85)]"
                        : done
                          ? "border-emerald-200 bg-gradient-to-br from-emerald-400 to-teal-500 text-white shadow-[0_0_16px_rgba(16,185,129,0.55)]"
                          : "border-white/75 bg-white/55 text-blue-700/75 shadow-sm backdrop-blur-md dark:border-blue-300/30 dark:bg-slate-900/75 dark:text-cyan-300/75"
                    }`}
                  >
                    {done && !active ? <Check className="h-4 w-4 stroke-[2.5]" /> : <Icon className="h-4 w-4" />}
                  </div>
                  <span
                    className={`text-[10px] tracking-tight ${active ? "font-extrabold" : done ? "font-bold" : "font-semibold"}`}
                    style={{
                      color: active
                        ? "var(--blow-primary)"
                        : done
                          ? "var(--text-primary)"
                          : "var(--text-muted)",
                    }}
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

      <div className="relative z-10 flex items-center justify-between gap-2 border-t pt-2.5 text-[11px]" style={{ borderColor: "var(--divider)" }}>
        <span className="truncate font-medium" style={{ color: "var(--text-muted)" }}>
          {currentTask ? (
            <>
              Active task: <span className="font-semibold" style={{ color: "var(--text-primary)" }}>{currentTask}</span>
            </>
          ) : (
            "Waiting for task execution..."
          )}
        </span>
        <span
          className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold capitalize"
          style={{
            background: "var(--pill-bg)",
            color: "var(--blow-primary)",
          }}
        >
          {workflowStage}
        </span>
      </div>
    </section>
  );
}
