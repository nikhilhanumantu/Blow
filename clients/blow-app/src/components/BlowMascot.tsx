import { motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, PauseCircle } from "lucide-react";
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
  md: "h-24 w-24",
  lg: "h-36 w-36",
  hero: "h-44 w-44 md:h-52 md:w-52",
};

export function BlowMascot({
  state = "idle",
  size = "md",
  showRing = false,
  showAura = true,
  className = "",
}: BlowMascotProps) {
  const src = state === "idle" && size === "hero" ? "/assets/mascot/executing.png" : MASCOT_SRC[state];

  const motionProps =
    state === "paused"
      ? { animate: { y: 0, rotate: 0, scale: 1 } }
      : state === "thinking"
        ? {
            animate: { y: [0, -5, 0], rotate: [-2.5, 2.5, -2.5] },
            transition: { duration: 3.6, repeat: Infinity, ease: "easeInOut" as const },
          }
        : state === "planning"
          ? {
              animate: { y: [0, -6, 0], scale: [1, 1.03, 1] },
              transition: { duration: 3.2, repeat: Infinity, ease: "easeInOut" as const },
            }
          : state === "executing"
            ? {
                animate: { x: [0, 5, 0], y: [0, -8, 0], scale: [1, 1.05, 1] },
                transition: { duration: 2.2, repeat: Infinity, ease: "easeInOut" as const },
              }
            : state === "completed"
              ? {
                  animate: { y: [0, -10, 0], scale: [1, 1.06, 1] },
                  transition: { duration: 1.8, repeat: Infinity, ease: "easeInOut" as const },
                }
              : state === "error"
                ? {
                    animate: { x: [0, -3, 3, -2, 0] },
                    transition: { duration: 0.65, repeat: Infinity, repeatDelay: 2.4 },
                  }
                : {
                    animate: { y: [0, -7, 0] },
                    transition: { duration: 4.2, repeat: Infinity, ease: "easeInOut" as const },
                  };

  const auraGradient =
    state === "error"
      ? "radial-gradient(circle, rgba(244,63,94,0.38) 0%, rgba(244,63,94,0) 70%)"
      : state === "completed"
        ? "radial-gradient(circle, rgba(16,185,129,0.4) 0%, rgba(22,217,245,0.22) 45%, transparent 72%)"
        : state === "executing"
          ? "radial-gradient(circle, rgba(22,217,245,0.5) 0%, rgba(134,98,255,0.35) 45%, transparent 74%)"
          : "radial-gradient(circle, rgba(22,217,245,0.34) 0%, rgba(40,123,255,0.22) 48%, transparent 72%)";

  return (
    <div className={`relative inline-flex items-center justify-center select-none ${SIZE_CLASSES[size]} ${className}`}>
      {showAura && (
        <div
          className={`pointer-events-none absolute -inset-4 rounded-full blur-2xl ${
            state === "paused" ? "opacity-30" : "animate-blow-pulse-glow"
          }`}
          style={{ background: auraGradient }}
        />
      )}

      {showRing && (
        <img
          src="/assets/decorative/energy-ring.png"
          alt=""
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-7 h-[calc(100%+3.5rem)] w-[calc(100%+3.5rem)] object-contain opacity-85 ${
            state === "thinking" || state === "executing"
              ? "animate-blow-spin-slow"
              : "animate-blow-float-slow"
          }`}
          draggable={false}
        />
      )}

      <motion.img
        key={src}
        src={src}
        alt={`BLOW mascot — ${state}`}
        initial={{ opacity: 0.75, scale: 0.94 }}
        animate={motionProps.animate}
        transition={motionProps.transition ?? { duration: 0.35 }}
        className={`relative z-10 h-full w-full object-contain drop-shadow-[0_12px_24px_rgba(21,94,239,0.28)] ${
          state === "paused" ? "grayscale-[0.25] opacity-85" : ""
        }`}
        draggable={false}
      />

      {state === "completed" && size !== "xs" && (
        <span className="absolute -right-1 -top-1 z-20 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg ring-2 ring-white/80">
          <CheckCircle2 className="h-4 w-4" />
        </span>
      )}

      {state === "error" && size !== "xs" && (
        <span className="absolute -right-1 -top-1 z-20 flex h-6 w-6 items-center justify-center rounded-full bg-rose-500 text-white shadow-lg ring-2 ring-white/80">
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
