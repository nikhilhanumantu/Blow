import { motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, PauseCircle, Sparkles } from "lucide-react";
import type { MascotState } from "../types";

const MASCOT_SRC: Record<MascotState, string> = {
  idle: "/assets/mascot/idle.png",
  thinking: "/assets/mascot/thinking.png",
  planning: "/assets/mascot/planning.png",
  executing: "/assets/mascot/executing.png",
  completed: "/assets/mascot/completed.png",
  error: "/assets/mascot/error.png",
  paused: "/assets/mascot/idle.png",
};

interface BlowMascotProps {
  state?: MascotState;
  size?: "xs" | "sm" | "md" | "lg" | "hero";
  showRing?: boolean;
  showAura?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BlowMascotProps["size"]>, string> = {
  xs: "h-10 w-10",
  sm: "h-16 w-16",
  md: "h-28 w-32",
  lg: "h-40 w-48",
  hero: "h-52 w-[268px] sm:h-60 sm:w-[310px] lg:h-64 lg:w-[332px]",
};

export function BlowMascot({
  state = "idle",
  size = "md",
  showRing = false,
  showAura = true,
  className = "",
}: BlowMascotProps) {
  const isHero = size === "hero";
  const src = state === "idle" && isHero ? "/assets/mascot/executing.png" : MASCOT_SRC[state];

  const motionProps =
    state === "paused"
      ? { animate: { y: 0, rotate: 0, scale: 1 } }
      : state === "thinking"
        ? {
            animate: { y: [0, -7, 0], rotate: [-3.5, 3.5, -3.5] },
            transition: { duration: 3.4, repeat: Infinity, ease: "easeInOut" as const },
          }
        : state === "planning"
          ? {
              animate: { y: [0, -9, 0], scale: [1, 1.03, 1], rotate: [-1, 1.2, -1] },
              transition: { duration: 3.2, repeat: Infinity, ease: "easeInOut" as const },
            }
          : state === "executing"
            ? {
                animate: { x: [0, 8, -2, 0], y: [0, -11, -3, 0], rotate: [-1.5, 1.5, -1.5], scale: [1, 1.05, 1] },
                transition: { duration: 2.3, repeat: Infinity, ease: "easeInOut" as const },
              }
            : state === "completed"
              ? {
                  animate: { y: [0, -12, 0], scale: [1, 1.07, 1], rotate: [0, 2, -2, 0] },
                  transition: { duration: 1.9, repeat: Infinity, ease: "easeInOut" as const },
                }
              : state === "error"
                ? {
                    animate: { x: [0, -3.5, 3.5, -2, 0] },
                    transition: { duration: 0.65, repeat: Infinity, repeatDelay: 2.4 },
                  }
                : {
                    animate: { y: [0, -10, 0], rotate: [-0.8, 0.8, -0.8] },
                    transition: { duration: 4.0, repeat: Infinity, ease: "easeInOut" as const },
                  };

  const auraGradient =
    state === "error"
      ? "radial-gradient(circle, rgba(244,63,94,0.38) 0%, rgba(244,63,94,0.12) 48%, transparent 74%)"
      : state === "completed"
        ? "radial-gradient(circle, rgba(52,211,153,0.38) 0%, rgba(92,190,255,0.3) 45%, rgba(124,99,240,0.16) 68%, transparent 78%)"
        : state === "executing"
          ? "radial-gradient(circle, rgba(102,172,255,0.44) 0%, rgba(124,99,240,0.34) 48%, rgba(56,201,236,0.22) 66%, transparent 78%)"
          : state === "thinking"
            ? "radial-gradient(circle, rgba(124,99,240,0.38) 0%, rgba(108,176,255,0.3) 48%, transparent 76%)"
            : state === "planning"
              ? "radial-gradient(circle, rgba(74,142,255,0.36) 0%, rgba(138,120,255,0.28) 50%, transparent 76%)"
              : "radial-gradient(circle, rgba(120,182,255,0.42) 0%, rgba(140,122,255,0.28) 48%, rgba(255,255,255,0.22) 66%, transparent 78%)";

  const showCapeTrail = (isHero && (state === "idle" || state === "executing")) || (size === "lg" && state === "executing");
  const showOrbitParticles = isHero || state === "thinking" || size === "lg";
  const showPlanningCards = isHero && state === "planning";
  const showCelebration = state === "completed" && (isHero || size === "lg" || size === "md");

  return (
    <div className={`relative inline-flex items-center justify-center select-none ${SIZE_CLASSES[size]} ${className}`}>
      {/* Layered glowing atmospheric aura */}
      {showAura && (
        <div
          className={`pointer-events-none absolute -inset-6 rounded-full blur-2xl ${
            state === "paused" ? "opacity-30" : "animate-blow-pulse-glow"
          }`}
          style={{ background: auraGradient }}
        />
      )}

      {/* Dual holographic energy rings */}
      {showRing && (
        <>
          <img
            src="/assets/decorative/energy-ring.png"
            alt=""
            aria-hidden="true"
            className={`pointer-events-none absolute -inset-7 h-[calc(100%+3.5rem)] w-[calc(100%+3.5rem)] object-contain opacity-88 drop-shadow-[0_0_20px_rgba(124,99,240,0.38)] ${
              state === "thinking" || state === "executing"
                ? "animate-blow-spin-slow"
                : "animate-blow-float-slow"
            }`}
            draggable={false}
          />
          <span
            aria-hidden="true"
            className="animate-blow-spin-reverse pointer-events-none absolute -inset-3 rounded-full border border-dashed border-white/70 shadow-[0_0_18px_rgba(124,99,240,0.24)]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-9 rounded-full border border-white/40 opacity-68"
            style={{
              transform: "rotateX(68deg) rotateZ(-8deg)",
              boxShadow: "0 0 24px rgba(102,162,255,0.28), inset 0 0 18px rgba(124,99,240,0.22)",
            }}
          />
        </>
      )}

      {/* Animated energy cape shimmer & speed trails behind mascot */}
      {showCapeTrail && (
        <div className="pointer-events-none absolute inset-0 z-[4] overflow-visible" aria-hidden="true">
          <div
            className="animate-blow-cape absolute left-[-10%] top-[28%] h-[42%] w-[52%] rounded-full blur-md"
            style={{
              background:
                "linear-gradient(90deg, rgba(124,92,255,0.1) 0%, rgba(124,92,255,0.58) 42%, rgba(15,217,245,0.72) 82%, transparent 100%)",
            }}
          />
          <span
            className="animate-blow-trail absolute left-[-8%] top-[34%] h-[3px] w-20 rounded-full bg-gradient-to-l from-cyan-300 via-blue-400 to-transparent shadow-[0_0_12px_rgba(15,217,245,0.95)]"
            style={{ ["--t-dur" as string]: "1.35s", ["--t-delay" as string]: "0s" }}
          />
          <span
            className="animate-blow-trail absolute left-[-14%] top-[49%] h-[4px] w-28 rounded-full bg-gradient-to-l from-violet-300 via-cyan-300 to-transparent shadow-[0_0_14px_rgba(124,92,255,0.9)]"
            style={{ ["--t-dur" as string]: "1.6s", ["--t-delay" as string]: "0.45s" }}
          />
          <span
            className="animate-blow-trail absolute left-[-6%] top-[64%] h-[2.5px] w-16 rounded-full bg-gradient-to-l from-cyan-200 via-blue-300 to-transparent shadow-[0_0_10px_rgba(15,217,245,0.9)]"
            style={{ ["--t-dur" as string]: "1.2s", ["--t-delay" as string]: "0.9s" }}
          />
        </div>
      )}

      {/* Orbiting holographic particles (Hero, Thinking, or Large) */}
      {showOrbitParticles && state !== "paused" && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center" aria-hidden="true">
          <span
            className="animate-blow-orbit absolute h-2.5 w-2.5 rounded-full bg-cyan-200 shadow-[0_0_14px_#0fd9f5,0_0_24px_#2578ff]"
            style={{ ["--orbit-r" as string]: isHero ? "132px" : "40px", ["--orbit-dur" as string]: state === "thinking" ? "4.6s" : "7.2s" }}
          />
          <span
            className="animate-blow-orbit absolute h-2 w-2 rounded-full bg-white shadow-[0_0_12px_#ffffff,0_0_20px_#0fd9f5]"
            style={{
              ["--orbit-r" as string]: isHero ? "116px" : "34px",
              ["--orbit-dur" as string]: state === "thinking" ? "5.8s" : "8.6s",
              animationDelay: "-2.8s",
            }}
          />
          <span
            className="animate-blow-orbit absolute h-2 w-2 rounded-full bg-violet-300 shadow-[0_0_12px_#9575ff]"
            style={{
              ["--orbit-r" as string]: isHero ? "148px" : "46px",
              ["--orbit-dur" as string]: state === "thinking" ? "6.6s" : "10s",
              animationDelay: "-4.5s",
            }}
          />
        </div>
      )}

      {/* Planning state floating checklist shards */}
      {showPlanningCards && (
        <div className="pointer-events-none absolute inset-0 z-20" aria-hidden="true">
          <motion.div
            animate={{ y: [0, -7, 0] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
            className="glass-holo-tile absolute -left-8 top-6 flex flex-col gap-1 rounded-xl bg-gradient-to-br from-cyan-400/55 to-blue-600/45 px-2.5 py-2"
          >
            <div className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
              <span className="h-1 w-8 rounded-full bg-white/90" />
            </div>
            <div className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-200" />
              <span className="h-1 w-6 rounded-full bg-white/75" />
            </div>
          </motion.div>
          <motion.div
            animate={{ y: [0, 7, 0] }}
            transition={{ duration: 3.1, repeat: Infinity, ease: "easeInOut", delay: 0.4 }}
            className="glass-holo-tile absolute -right-6 bottom-8 flex flex-col gap-1 rounded-xl bg-gradient-to-br from-blue-500/55 to-violet-500/45 px-2.5 py-2"
          >
            <div className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-200" />
              <span className="h-1 w-7 rounded-full bg-white/90" />
            </div>
            <div className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-white/60" />
              <span className="h-1 w-5 rounded-full bg-white/65" />
            </div>
          </motion.div>
        </div>
      )}

      {/* Main BLOW mascot sprite */}
      <motion.div
        className="relative z-10 flex h-full w-full items-center justify-center"
        initial={{ opacity: 0.8, scale: 0.94 }}
        animate={motionProps.animate}
        transition={motionProps.transition ?? { duration: 0.35 }}
      >
        <img
          key={src}
          src={src}
          alt={`BLOW mascot — ${state}`}
          className={`h-full w-full object-contain drop-shadow-[0_18px_32px_rgba(16,72,212,0.42)] ${
            state === "paused" ? "grayscale-[0.25] opacity-85" : ""
          }`}
          draggable={false}
        />

        {/* Subtle glowing cyan eye-visor pulse / blink highlight on hero mascot */}
        {isHero && state !== "paused" && state !== "error" && (
          <span
            aria-hidden="true"
            className={`animate-blow-eye-blink pointer-events-none absolute h-[14%] w-[24%] rounded-full blur-md ${
              state === "executing" || state === "idle"
                ? "left-[54%] top-[35%]"
                : "left-[43%] top-[30%]"
            }`}
            style={{
              background: "radial-gradient(ellipse, rgba(66,245,255,0.85) 0%, rgba(15,217,245,0.2) 60%, transparent 100%)",
            }}
          />
        )}
      </motion.div>

      {/* Celebratory sparkle accents for Completed state */}
      {showCelebration && (
        <div className="pointer-events-none absolute inset-0 z-20" aria-hidden="true">
          <motion.span
            animate={{ scale: [0.8, 1.3, 0.8], opacity: [0.6, 1, 0.6] }}
            transition={{ duration: 1.6, repeat: Infinity }}
            className="absolute -left-2 top-3 text-cyan-200 drop-shadow-[0_0_8px_#0fd9f5]"
          >
            <Sparkles className={isHero ? "h-6 w-6" : "h-4 w-4"} />
          </motion.span>
          <motion.span
            animate={{ scale: [1.2, 0.8, 1.2], opacity: [1, 0.55, 1] }}
            transition={{ duration: 1.9, repeat: Infinity, delay: 0.3 }}
            className="absolute right-0 top-1 text-emerald-300 drop-shadow-[0_0_8px_#34d399]"
          >
            <Sparkles className={isHero ? "h-5 w-5" : "h-3.5 w-3.5"} />
          </motion.span>
        </div>
      )}

      {state === "completed" && size !== "xs" && (
        <span className="absolute -right-1 -top-1 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 text-white shadow-[0_0_18px_rgba(16,185,129,0.7)] ring-2 ring-white/90">
          <CheckCircle2 className="h-4 w-4" />
        </span>
      )}

      {state === "error" && size !== "xs" && (
        <span className="absolute -right-1 -top-1 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-[0_0_16px_rgba(244,63,94,0.65)] ring-2 ring-white/90">
          <AlertTriangle className="h-3.5 w-3.5" />
        </span>
      )}

      {state === "paused" && size !== "xs" && (
        <span className="absolute -bottom-1 right-0 z-20 flex h-6 w-6 items-center justify-center rounded-full bg-slate-600 text-white shadow-lg ring-2 ring-white/80">
          <PauseCircle className="h-3.5 w-3.5" />
        </span>
      )}
    </div>
  );
}
