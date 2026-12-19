import { motion } from "framer-motion";
import { Activity, Check, CheckCircle2, Layers, PlayCircle, Wrench } from "lucide-react";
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
      ? "bg-rose-500/20 text-rose-700 border-rose-400/50 dark:text-rose-200"
      : status === "acting" || status === "listening"
        ? "bg-blue-500/20 text-blue-800 border-cyan-300/60 dark:text-cyan-200"
        : "bg-emerald-500/20 text-emerald-800 border-emerald-400/55 dark:text-emerald-200";

  // Luminous vertical progress tied strictly to activityStage
  const lineFillPercent =
    currentIdx <= 1
      ? 0
      : currentIdx >= ORDER.length - 1
        ? 100
        : ((currentIdx - 1) / (STEPS.length - 1)) * 100;

  return (
    <aside className="flex w-[278px] shrink-0 flex-col gap-3.5 overflow-y-auto blow-scroll p-3.5 pl-0">
      <section className="glass-panel-strong flex flex-col rounded-2xl p-4">
        <div className="relative z-10 mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-cyan-400 text-white shadow-[0_4px_12px_rgba(37,120,255,0.4)]">
              <Activity className="h-3.5 w-3.5" />
            </div>
            <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
              Agent Activity
            </h2>
          </div>
          <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold backdrop-blur-md ${badgeStyle}`}>
            {badgeText}
          </span>
        </div>

        <div className="relative z-10 flex flex-col gap-3">
          <div
            className="pointer-events-none absolute bottom-6 left-[17px] top-6 w-[2.5px] overflow-hidden rounded-full bg-blue-900/12 dark:bg-white/15"
          >
            <motion.div
              className="w-full rounded-full"
              initial={false}
              animate={{ height: `${lineFillPercent}%` }}
              transition={{ type: "spring", stiffness: 120, damping: 20 }}
              style={{
                background: "linear-gradient(180deg, #38c9ec 0%, #3474ff 52%, #7c63f0 100%)",
                boxShadow: "0 0 10px rgba(74, 142, 255, 0.55)",
              }}
            />
          </div>

          {STEPS.map((step, i) => {
            const stepOrderIdx = i + 1;
            const isActive = activityStage === step.id;
            const isCompleted = currentIdx > stepOrderIdx;
            const Icon = step.icon;
            return (
              <div
                key={step.id}
                className={`relative flex items-start gap-3 rounded-xl border p-2 transition-all duration-200 ${
                  isActive
                    ? "border-cyan-300/90 bg-white/62 shadow-[0_8px_20px_rgba(15,217,245,0.28)] dark:border-cyan-400/60 dark:bg-blue-500/20"
                    : "border-transparent hover:bg-white/25 dark:hover:bg-white/5"
                }`}
              >
                <span
                  className={`relative z-10 mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-all ${
                    isActive
                      ? "border-cyan-200 bg-gradient-to-br from-cyan-400 to-blue-600 shadow-[0_0_14px_rgba(15,217,245,0.9)]"
                      : isCompleted
                        ? "border-emerald-200 bg-gradient-to-br from-emerald-400 to-teal-500 text-white shadow-[0_0_10px_rgba(16,185,129,0.5)]"
                        : "border-blue-500/55 bg-white/85 dark:border-cyan-300/45 dark:bg-slate-900"
                  }`}
                >
                  {isCompleted && !isActive && <Check className="h-3 w-3 stroke-[3]" />}
                  {isActive && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                </span>

                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <div
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition-all ${
                      isActive
                        ? "blow-gradient-btn border-white/60"
                        : isCompleted
                          ? "border-emerald-300/70 bg-emerald-500/18 text-emerald-700 dark:text-emerald-300"
                          : "border-white/65 bg-white/45 text-blue-700 dark:border-blue-300/25 dark:bg-blue-900/35 dark:text-cyan-300"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                      {step.title}
                    </div>
                    <div className="text-[11px] font-medium leading-snug" style={{ color: "var(--text-muted)" }}>
                      {step.desc}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Atmospheric Mascot Mission Card */}
      <section className="glass-panel-strong flex flex-col items-center overflow-hidden rounded-2xl text-center">
        <div
          className="relative flex w-full items-center justify-center overflow-hidden px-4 py-6"
          style={{
            background:
              "linear-gradient(155deg, #8ec0ff 0%, #c8ddff 44%, #bdbaff 82%, #a99aff 100%)",
          }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at 50% 34%, rgba(255,255,255,0.58), rgba(142,192,255,0.22) 48%, transparent 74%)",
            }}
          />
          <img
            src="/assets/decorative/energy-wave.png"
            alt=""
            aria-hidden="true"
            className="animate-blow-wave-drift pointer-events-none absolute -left-8 bottom-1 w-48 opacity-90"
            draggable={false}
          />
          <img
            src="/assets/decorative/mountain-clouds.png"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-3 right-0 w-52 opacity-85"
            draggable={false}
          />
          <span
            aria-hidden="true"
            className="animate-blow-particle absolute left-6 top-6 h-1.5 w-1.5 rounded-full bg-white shadow-[0_0_10px_#fff]"
          />
          <span
            aria-hidden="true"
            className="animate-blow-particle absolute right-7 top-10 h-2 w-2 rounded-full bg-cyan-200 shadow-[0_0_10px_#0fd9f5]"
            style={{ ["--p-delay" as string]: "1.2s" }}
          />
          <BlowMascot state={mascotState === "idle" ? "executing" : mascotState} size="md" showAura />
        </div>
        <div className="relative z-10 w-full px-4 py-3.5">
          <div className="text-sm font-extrabold" style={{ color: "var(--text-primary)" }}>
            {mascotState === "error"
              ? "Needs attention"
              : mascotState === "executing"
                ? "In flight"
                : mascotState === "completed"
                  ? "Mission complete"
                  : "Ready for takeoff"}
          </div>
          <p className="mt-0.5 text-xs font-medium" style={{ color: "var(--text-muted)" }}>
            Give me a task and I&apos;ll dive in.
          </p>
        </div>
      </section>
    </aside>
  );
}
