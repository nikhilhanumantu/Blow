import { Activity, CheckCircle2, Layers, PlayCircle, Wrench } from "lucide-react";
import { useBlowStore } from "../store/useBlowStore";
import type { ActivityStage } from "../types";
import { BlowMascot } from "./BlowMascot";

const STEPS: { id: Exclude<ActivityStage, "idle" | "done">; title: string; desc: string; icon: typeof Layers }[] = [
  { id: "plan", title: "Plan", desc: "Understand and break down the task", icon: Layers },
  { id: "tools", title: "Tools", desc: "Select the right tools", icon: Wrench },
  { id: "execute", title: "Execute", desc: "Perform actions on Windows", icon: PlayCircle },
  { id: "verify", title: "Verify", desc: "Check and confirm the results", icon: CheckCircle2 },
];

const ORDER: ActivityStage[] = ["idle", "plan", "tools", "execute", "verify", "done"];

export function AgentActivityPanel() {
  const activityStage = useBlowStore((s) => s.activityStage);
  const status = useBlowStore((s) => s.status);
  const mascotState = useBlowStore((s) => s.mascotState);
  const currentIdx = ORDER.indexOf(activityStage);

  const badgeText =
    status === "error"
      ? "Error"
      : status === "listening"
        ? "Listening"
        : status === "acting"
          ? "Active"
          : activityStage === "done"
            ? "Done"
            : "Ready";

  const badgeStyle =
    status === "error"
      ? "bg-rose-500/15 text-rose-600 dark:text-rose-300"
      : status === "acting" || status === "listening"
        ? "bg-blue-500/15 text-blue-700 dark:text-cyan-300"
        : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";

  return (
    <aside className="flex w-[272px] shrink-0 flex-col gap-3.5 overflow-y-auto blow-scroll p-3.5 pl-0">
      <section className="glass-panel-strong flex flex-col rounded-2xl p-4">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-blue-600 dark:text-cyan-400" />
            <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
              Agent Activity
            </h2>
          </div>
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeStyle}`}>
            {badgeText}
          </span>
        </div>

        <div className="relative flex flex-col gap-4">
          {/* Vertical timeline connector */}
          <div
            className="pointer-events-none absolute bottom-4 left-[9px] top-4 w-[1.5px]"
            style={{
              background: "linear-gradient(180deg, rgba(22,217,245,0.6), rgba(40,123,255,0.35), rgba(134,98,255,0.25))",
            }}
          />

          {STEPS.map((step, i) => {
            const stepOrderIdx = i + 1;
            const isActive = activityStage === step.id;
            const isCompleted = currentIdx > stepOrderIdx;
            const Icon = step.icon;
            return (
              <div
                key={step.id}
                className={`relative flex items-start gap-3 rounded-xl p-1.5 transition-all ${
                  isActive ? "bg-white/55 shadow-sm dark:bg-blue-500/15" : ""
                }`}
              >
                <span
                  className={`relative z-10 mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-all ${
                    isActive
                      ? "border-cyan-400 bg-blue-600 shadow-[0_0_12px_rgba(22,217,245,0.75)]"
                      : isCompleted
                        ? "border-emerald-400 bg-emerald-500"
                        : "border-blue-400/70 bg-white/80 dark:bg-slate-900"
                  }`}
                >
                  {(isActive || isCompleted) && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                </span>
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <div
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      isActive ? "bg-blue-600 text-white" : "bg-blue-500/10 text-blue-600 dark:text-cyan-300"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                      {step.title}
                    </div>
                    <div className="text-[11px] leading-snug" style={{ color: "var(--text-muted)" }}>
                      {step.desc}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Ready for takeoff preview card matching Reference Image 1 */}
      <section className="glass-panel-strong flex flex-col items-center overflow-hidden rounded-2xl text-center">
        <div
          className="relative flex w-full items-center justify-center overflow-hidden px-4 py-5"
          style={{
            background: "linear-gradient(150deg, #9cc8ff 0%, #c8e0ff 48%, #b9b5ff 100%)",
          }}
        >
          <img
            src="/assets/decorative/energy-wave.png"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute -left-6 bottom-2 w-40 opacity-85"
            draggable={false}
          />
          <img
            src="/assets/decorative/mountain-clouds.png"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-2 right-0 w-44 opacity-80"
            draggable={false}
          />
          <BlowMascot state={mascotState === "idle" ? "executing" : mascotState} size="md" showAura />
        </div>
        <div className="px-4 py-3.5">
          <div className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
            {mascotState === "error"
              ? "Needs attention"
              : mascotState === "executing"
                ? "In flight"
                : mascotState === "completed"
                  ? "Mission complete"
                  : "Ready for takeoff"}
          </div>
          <p className="mt-0.5 text-xs" style={{ color: "var(--text-muted)" }}>
            Give me a task and I&apos;ll dive in.
          </p>
        </div>
      </section>
    </aside>
  );
}
