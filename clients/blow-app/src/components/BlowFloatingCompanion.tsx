import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Folder,
  Globe,
  HelpCircle,
  LayoutGrid,
  Pause,
  Play,
  Sparkles,
  Square,
  X,
  Zap,
} from "lucide-react";
import { useBlowStore } from "../store/useBlowStore";
import type { MascotState } from "../types";

const COMPANION_SRC: Record<MascotState, string> = {
  idle: "/assets/mascot/idle.png",
  thinking: "/assets/mascot/thinking.png",
  planning: "/assets/mascot/planning.png",
  executing: "/assets/mascot/executing.png",
  completed: "/assets/mascot/completed.png",
  error: "/assets/mascot/error.png",
  paused: "/assets/mascot/idle.png",
};

function deriveCompanionStatus(
  mascotState: MascotState,
  currentTask: string,
  statusText: string,
  errorMessage: string | null,
  isPreviewMode: boolean
): string {
  if (mascotState === "error") {
    return errorMessage || statusText || "Attention needed";
  }
  if (mascotState === "completed") {
    return "Task completed!";
  }
  if (mascotState === "paused") {
    return "Paused — hovering";
  }
  if (isPreviewMode) {
    if (statusText.toLowerCase().includes("microphone")) {
      return "Preview mode — mic needs Windows Tauri app";
    }
    if (currentTask) {
      return "Preview mode — launch desktop app to run tasks";
    }
    return statusText || "Preview mode (desktop backend unavailable)";
  }

  const combined = `${currentTask} ${statusText}`.trim();
  const lower = combined.toLowerCase();

  if (mascotState === "thinking") {
    return statusText && !statusText.toLowerCase().includes("preview mode")
      ? statusText
      : "Analyzing your request...";
  }
  if (mascotState === "planning") {
    return currentTask ? `Planning: ${currentTask.slice(0, 42)}${currentTask.length > 42 ? "..." : ""}` : "Creating task plan...";
  }
  if (mascotState === "executing") {
    if (lower.includes("organiz") || lower.includes("download") || lower.includes("file") || lower.includes("folder")) {
      return "Organizing your files...";
    }
    if (lower.includes("visual studio") || lower.includes("vscode") || lower.includes("vs code")) {
      return "Opening Visual Studio Code...";
    }
    if (lower.includes("notepad")) {
      return "Opening Notepad...";
    }
    if (lower.includes("browser") || lower.includes("search") || lower.includes("web")) {
      return "Browsing the web...";
    }
    if (statusText && !statusText.toLowerCase().includes("preview mode")) {
      return statusText;
    }
    return "Executing your task...";
  }
  return statusText || "Ready to help";
}

function getContextualToolIcon(text: string) {
  const lower = text.toLowerCase();
  if (lower.includes("file") || lower.includes("folder") || lower.includes("organiz") || lower.includes("download")) {
    return Folder;
  }
  if (lower.includes("code") || lower.includes("python") || lower.includes("script") || lower.includes("studio")) {
    return Code2;
  }
  if (lower.includes("web") || lower.includes("browser") || lower.includes("search")) {
    return Globe;
  }
  if (lower.includes("app") || lower.includes("open") || lower.includes("window") || lower.includes("notepad")) {
    return LayoutGrid;
  }
  return Zap;
}

interface BlowFloatingCompanionProps {
  visible: boolean;
  onCancel: () => void;
  onPauseToggle: () => void;
}

export function BlowFloatingCompanion({
  visible,
  onCancel,
  onPauseToggle,
}: BlowFloatingCompanionProps) {
  const mascotState = useBlowStore((s) => s.mascotState);
  const currentTask = useBlowStore((s) => s.currentTask);
  const statusText = useBlowStore((s) => s.statusText);
  const errorMessage = useBlowStore((s) => s.errorMessage);
  const status = useBlowStore((s) => s.status);
  const isPaused = useBlowStore((s) => s.isPaused);
  const isPreviewMode = useBlowStore((s) => s.isPreviewMode);
  const lastReply = useBlowStore((s) => s.lastReply);
  const resetNewTask = useBlowStore((s) => s.resetNewTask);

  const label = deriveCompanionStatus(mascotState, currentTask, statusText, errorMessage, isPreviewMode);
  const ToolIcon = getContextualToolIcon(`${currentTask} ${statusText}`);
  const src = COMPANION_SRC[mascotState];

  // Smooth skydiving-inspired motion per state (layered Framer Motion + CSS)
  const flightAnimation =
    mascotState === "executing"
      ? {
          x: [-26, 22, -6, 18, -26],
          y: [0, -8, -3, -10, 0],
        }
      : mascotState === "completed"
        ? { x: 0, y: [0, -10, 0] }
        : mascotState === "error"
          ? { x: [0, -4, 4, -2, 0], y: 0 }
          : mascotState === "paused"
            ? { x: 0, y: [0, -2, 0] }
            : mascotState === "planning"
              ? { x: [-6, 6, -6], y: [0, -7, 0] }
              : mascotState === "thinking"
                ? { x: 0, y: [0, -6, 0] }
                : { x: 0, y: [0, -5, 0] };

  const flightTransition =
    mascotState === "executing"
      ? { duration: 7.4, repeat: Infinity, ease: "easeInOut" as const }
      : mascotState === "completed"
        ? { duration: 1.8, repeat: Infinity, ease: "easeInOut" as const }
        : mascotState === "error"
          ? { duration: 0.7, repeat: Infinity, repeatDelay: 2.6 }
          : mascotState === "paused"
            ? { duration: 4.5, repeat: Infinity, ease: "easeInOut" as const }
            : { duration: 3.8, repeat: Infinity, ease: "easeInOut" as const };

  const characterMotion =
    mascotState === "thinking"
      ? { rotate: [-4, 4, -4], scale: [1, 1.03, 1] }
      : mascotState === "executing"
        ? { rotate: [-3.5, 2.5, -2.5, 3, -3.5], scale: [1, 1.05, 1] }
        : mascotState === "completed"
          ? { rotate: [0, 3, -3, 0], scale: [1, 1.08, 1] }
          : mascotState === "paused"
            ? { rotate: 0, scale: 0.96 }
            : { rotate: [-1.5, 1.5, -1.5], scale: 1 };

  const auraColor =
    mascotState === "error"
      ? "radial-gradient(circle, rgba(244,63,94,0.42), transparent 72%)"
      : mascotState === "completed"
        ? "radial-gradient(circle, rgba(52,211,153,0.42), rgba(56,201,236,0.28) 50%, transparent 74%)"
        : mascotState === "executing"
          ? "radial-gradient(circle, rgba(56,201,236,0.44), rgba(124,99,240,0.34) 50%, transparent 74%)"
          : "radial-gradient(circle, rgba(74,142,255,0.36), rgba(124,99,240,0.24) 52%, transparent 74%)";

  const canDismiss = mascotState === "completed" || mascotState === "error" || mascotState === "paused" || status !== "acting";
  const showActiveControls = status === "acting" || isPaused;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="blow-floating-companion"
          initial={{ opacity: 0, y: -120, scale: 0.78 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -90, scale: 0.8 }}
          transition={{ type: "spring", stiffness: 130, damping: 18 }}
          className="pointer-events-none absolute bottom-4 left-0 right-0 z-30 flex flex-col items-center justify-end gap-2.5 px-4 lg:right-[278px]"
        >
          {/* Compact floating frosted reply bubble when Gemini returns a real answer */}
          <AnimatePresence>
            {lastReply && (mascotState === "completed" || mascotState === "executing") && (
              <motion.div
                key="companion-reply-bubble"
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ duration: 0.22 }}
                className="glass-panel-strong pointer-events-auto relative max-h-40 w-full max-w-[540px] overflow-y-auto blow-scroll rounded-2xl border-blue-200/85 px-4 py-3 text-left shadow-[0_18px_40px_rgba(32,68,168,0.22)]"
              >
                <div className="relative z-10 flex items-start gap-2.5">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-cyan-300" />
                  <p className="flex-1 whitespace-pre-wrap text-xs font-medium leading-relaxed" style={{ color: "var(--text-primary)" }}>
                    {lastReply}
                  </p>
                  <button
                    type="button"
                    onClick={resetNewTask}
                    title="Dismiss reply and return BLOW to Home"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition hover:bg-blue-500/15"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <motion.div
            animate={flightAnimation}
            transition={flightTransition}
            className="group pointer-events-auto relative flex items-center gap-3"
          >
            {/* Skydiving wind & blue-purple cape energy trails behind flying robot */}
            {(mascotState === "executing" || mascotState === "thinking" || mascotState === "planning") && (
              <div className="pointer-events-none absolute -left-16 top-1/2 h-16 w-28 -translate-y-1/2 overflow-visible" aria-hidden="true">
                <div
                  className="animate-blow-cape absolute right-0 top-[24%] h-7 w-24 rounded-full blur-md"
                  style={{
                    background:
                      "linear-gradient(90deg, rgba(124,99,240,0.06) 0%, rgba(124,99,240,0.5) 45%, rgba(56,201,236,0.55) 85%, transparent 100%)",
                  }}
                />
                <span
                  className="animate-blow-trail absolute right-2 top-[28%] h-[2.5px] w-16 rounded-full bg-gradient-to-l from-sky-300 via-indigo-400 to-transparent shadow-[0_0_10px_rgba(124,99,240,0.75)]"
                  style={{ ["--t-dur" as string]: "1.35s", ["--t-delay" as string]: "0s" }}
                />
                <span
                  className="animate-blow-trail absolute right-0 top-[52%] h-[3px] w-20 rounded-full bg-gradient-to-l from-violet-300 via-blue-400 to-transparent shadow-[0_0_10px_rgba(56,201,236,0.7)]"
                  style={{ ["--t-dur" as string]: "1.65s", ["--t-delay" as string]: "0.4s" }}
                />
                <span
                  className="animate-blow-trail-dot absolute right-6 top-[36%] h-1.5 w-1.5 rounded-full bg-white shadow-[0_0_8px_#fff]"
                  style={{ ["--td-dur" as string]: "1.15s", ["--td-delay" as string]: "0.2s", ["--td-y" as string]: "-6px" }}
                />
                <span
                  className="animate-blow-trail-dot absolute right-4 top-[58%] h-1.5 w-1.5 rounded-full bg-violet-200 shadow-[0_0_8px_#9a82ff]"
                  style={{ ["--td-dur" as string]: "1.4s", ["--td-delay" as string]: "0.65s", ["--td-y" as string]: "5px" }}
                />
              </div>
            )}

            {/* Flying BLOW Robot Avatar */}
            <div className="relative flex h-[78px] w-[96px] shrink-0 items-center justify-center select-none">
              {/* Soft atmospheric halo */}
              <div
                className={`pointer-events-none absolute -inset-3 rounded-full blur-xl ${
                  mascotState === "paused" ? "opacity-35" : "animate-blow-pulse-glow"
                }`}
                style={{ background: auraColor }}
              />

              {/* Circular energy ring for planning / executing / thinking */}
              {mascotState !== "paused" && (
                <img
                  src="/assets/decorative/energy-ring.png"
                  alt=""
                  aria-hidden="true"
                  className={`pointer-events-none absolute -inset-3 h-[calc(100%+1.5rem)] w-[calc(100%+1.5rem)] object-contain opacity-80 ${
                    mascotState === "executing" || mascotState === "planning"
                      ? "animate-blow-spin-slow"
                      : "animate-blow-float-slow"
                  }`}
                  draggable={false}
                />
              )}

              {/* Orbiting holographic particles in thinking state */}
              {mascotState === "thinking" && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
                  <span
                    className="animate-blow-orbit absolute h-2 w-2 rounded-full bg-cyan-200 shadow-[0_0_8px_#38c9ec]"
                    style={{ ["--orbit-r" as string]: "40px", ["--orbit-dur" as string]: "3.8s" }}
                  />
                  <span
                    className="animate-blow-orbit absolute h-1.5 w-1.5 rounded-full bg-violet-300 shadow-[0_0_8px_#9a82ff]"
                    style={{ ["--orbit-r" as string]: "34px", ["--orbit-dur" as string]: "4.8s", animationDelay: "-2s" }}
                  />
                </div>
              )}

              {/* Mini floating holographic checklist cards in planning state */}
              {mascotState === "planning" && (
                <>
                  <motion.div
                    animate={{ y: [0, -5, 0] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                    className="glass-holo-tile absolute -left-4 top-0 flex flex-col gap-0.5 rounded-lg bg-gradient-to-br from-blue-400/65 to-indigo-500/55 px-1.5 py-1"
                  >
                    <span className="h-0.5 w-4 rounded-full bg-white/90" />
                    <span className="h-0.5 w-3 rounded-full bg-white/70" />
                  </motion.div>
                  <motion.div
                    animate={{ y: [0, 4, 0] }}
                    transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut", delay: 0.3 }}
                    className="glass-holo-tile absolute -right-2 bottom-1 flex flex-col gap-0.5 rounded-lg bg-gradient-to-br from-sky-400/65 to-violet-500/55 px-1.5 py-1"
                  >
                    <span className="h-0.5 w-3.5 rounded-full bg-white/90" />
                    <span className="h-0.5 w-2.5 rounded-full bg-white/70" />
                  </motion.div>
                </>
              )}

              {/* Supplied BLOW mascot sprite */}
              <motion.img
                key={src}
                src={src}
                alt={`BLOW companion — ${mascotState}`}
                animate={characterMotion}
                transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
                className={`relative z-10 h-full w-full object-contain drop-shadow-[0_10px_20px_rgba(32,68,168,0.34)] ${
                  mascotState === "paused" ? "grayscale-[0.2] opacity-85" : ""
                }`}
                draggable={false}
              />

              {/* Subtle eye-blink glow */}
              {mascotState === "idle" && (
                <span
                  aria-hidden="true"
                  className="animate-blow-eye-blink pointer-events-none absolute left-[43%] top-[30%] z-20 h-[14%] w-[24%] rounded-full blur-sm"
                  style={{
                    background: "radial-gradient(ellipse, rgba(56,201,236,0.75), transparent 72%)",
                  }}
                />
              )}

              {/* Contextual holographic tool badge during execution */}
              {mascotState === "executing" && (
                <motion.span
                  animate={{ y: [0, -4, 0], scale: [1, 1.08, 1] }}
                  transition={{ duration: 2.1, repeat: Infinity, ease: "easeInOut" }}
                  className="glass-holo-tile absolute -right-1 top-0 z-20 flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500/80 to-violet-500/80 text-white"
                >
                  <ToolIcon className="h-3.5 w-3.5" />
                </motion.span>
              )}

              {/* Thinking symbol badge */}
              {mascotState === "thinking" && (
                <motion.span
                  animate={{ y: [0, -4, 0] }}
                  transition={{ duration: 2.0, repeat: Infinity }}
                  className="absolute -right-1 top-0 z-20 flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-violet-500 text-white shadow-md ring-2 ring-white/80"
                >
                  <HelpCircle className="h-3 w-3" />
                </motion.span>
              )}

              {/* Completed celebratory checkmark & sparkles */}
              {mascotState === "completed" && (
                <>
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="absolute -right-1 top-0 z-20 flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-cyan-400 text-white shadow-[0_0_16px_rgba(52,211,153,0.65)] ring-2 ring-white/90"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                  </motion.span>
                  <motion.span
                    animate={{ scale: [0.8, 1.25, 0.8], opacity: [0.5, 1, 0.5] }}
                    transition={{ duration: 1.5, repeat: Infinity }}
                    className="absolute -left-1 top-1 z-20 text-cyan-300 drop-shadow-[0_0_8px_#38c9ec]"
                  >
                    <Sparkles className="h-4 w-4" />
                  </motion.span>
                </>
              )}

              {/* Error indicator badge */}
              {mascotState === "error" && (
                <span className="absolute -right-1 top-0 z-20 flex h-6 w-6 items-center justify-center rounded-full bg-rose-500 text-white shadow-[0_0_14px_rgba(244,63,94,0.6)] ring-2 ring-white/90">
                  <AlertTriangle className="h-3.5 w-3.5" />
                </span>
              )}
            </div>

            {/* Compact floating frosted status label */}
            <div className="glass-panel-strong relative flex items-center gap-2.5 rounded-full px-4 py-2 shadow-[0_14px_34px_rgba(32,68,168,0.22),0_0_16px_rgba(124,99,240,0.16)]">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  mascotState === "error"
                    ? "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.75)]"
                    : mascotState === "completed"
                      ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]"
                      : mascotState === "paused"
                        ? "bg-slate-400"
                        : "animate-pulse bg-blue-500 shadow-[0_0_10px_rgba(56,201,236,0.85)]"
                }`}
              />
              <span
                className="relative z-10 max-w-[260px] truncate text-xs font-bold"
                style={{ color: "var(--text-primary)" }}
              >
                {label}
              </span>

              {/* Discreet companion controls (pause/stop while active, dismiss to return mascot to hero) */}
              <div className="relative z-10 flex items-center gap-1 border-l pl-2" style={{ borderColor: "var(--divider)" }}>
                {showActiveControls && (
                  <>
                    <button
                      type="button"
                      onClick={onPauseToggle}
                      title={isPaused ? "Resume" : "Pause"}
                      className="flex h-6 w-6 items-center justify-center rounded-full transition hover:bg-blue-500/15"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {isPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={onCancel}
                      title="Stop task"
                      className="flex h-6 w-6 items-center justify-center rounded-full text-rose-600 transition hover:bg-rose-500/15 dark:text-rose-300"
                    >
                      <Square className="h-2.5 w-2.5 fill-current" />
                    </button>
                  </>
                )}
                {canDismiss && (
                  <button
                    type="button"
                    onClick={resetNewTask}
                    title="Return BLOW to Home"
                    className="flex h-6 w-6 items-center justify-center rounded-full transition hover:bg-blue-500/15"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
