import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  Check,
  Code2,
  Folder,
  Globe,
  LayoutGrid,
  RefreshCw,
  Sparkles,
  Zap,
} from "lucide-react";
import { useBlowStore } from "../store/useBlowStore";
import type { InputMode } from "../types";
import { AIInputBar } from "./AIInputBar";
import { BlowMascot } from "./BlowMascot";
import { QuickActionCard } from "./QuickActionCard";

const MODES: { id: InputMode; label: string }[] = [
  { id: "dry-run", label: "Dry-run" },
  { id: "background", label: "Background" },
  { id: "drive", label: "Drive" },
  { id: "guide", label: "Guide" },
];

const HERO_PARTICLES = [
  { left: "16%", top: "18%", size: 4.5, dur: "4.6s", delay: "0s" },
  { left: "26%", top: "48%", size: 3.5, dur: "5.2s", delay: "0.9s" },
  { left: "36%", top: "14%", size: 4, dur: "4.9s", delay: "1.5s" },
  { left: "66%", top: "16%", size: 4.5, dur: "4.7s", delay: "0.4s" },
  { left: "78%", top: "42%", size: 4, dur: "5.5s", delay: "1.2s" },
  { left: "86%", top: "24%", size: 3.5, dur: "4.3s", delay: "2.0s" },
];

interface MainWorkspaceProps {
  onSubmit: () => void;
  onToggleVoice: () => void;
  onRefreshWindows: () => void;
  companionActive: boolean;
}

export function MainWorkspace({
  onSubmit,
  onToggleVoice,
  onRefreshWindows,
  companionActive,
}: MainWorkspaceProps) {
  const mascotState = useBlowStore((s) => s.mascotState);
  const setPrompt = useBlowStore((s) => s.setPrompt);
  const setActiveTab = useBlowStore((s) => s.setActiveTab);
  const mode = useBlowStore((s) => s.mode);
  const setMode = useBlowStore((s) => s.setMode);
  const targetApp = useBlowStore((s) => s.targetApp);
  const setTargetApp = useBlowStore((s) => s.setTargetApp);
  const windows = useBlowStore((s) => s.windows);
  const transcript = useBlowStore((s) => s.transcript);
  const activityNote = useBlowStore((s) => s.activityNote);
  const errorMessage = useBlowStore((s) => s.errorMessage);

  const quickActions = [
    {
      title: "Organize Files",
      icon: Folder,
      prompt: "Organize my Downloads folder by file type",
      accent: "linear-gradient(135deg, #2d79ff 0%, #5c8dff 100%)",
      glow: "rgba(52, 116, 255, 0.34)",
    },
    {
      title: "Open Apps",
      icon: LayoutGrid,
      prompt: "Open Notepad and arrange it on the right half",
      accent: "linear-gradient(135deg, #4b6fff 0%, #7c63f0 100%)",
      glow: "rgba(104, 102, 245, 0.34)",
    },
    {
      title: "Automate Task",
      icon: Zap,
      prompt: "Create a daily workflow checklist in my notes",
      accent: "linear-gradient(135deg, #2d9dff 0%, #3474ff 100%)",
      glow: "rgba(52, 136, 255, 0.34)",
    },
    {
      title: "Browse Web",
      icon: Globe,
      prompt: "Open my browser and search for Windows productivity tips",
      accent: "linear-gradient(135deg, #32b8e8 0%, #3b7cff 100%)",
      glow: "rgba(56, 178, 236, 0.32)",
    },
    {
      title: "Write Code",
      icon: Code2,
      prompt: "Open my code editor and draft a Python automation script",
      accent: "linear-gradient(135deg, #6260f5 0%, #9b72f5 100%)",
      glow: "rgba(134, 98, 246, 0.34)",
    },
    {
      title: "More Tools",
      icon: Sparkles,
      prompt: "",
      accent: "linear-gradient(135deg, #3474ff 0%, #6d6dff 52%, #926df5 100%)",
      glow: "rgba(124, 99, 240, 0.34)",
    },
  ];

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-y-auto blow-scroll p-3.5">
      {/* Full-Height Expanded Original Hero Workspace */}
      <section className="glass-hero-panel relative flex min-h-full flex-1 flex-col items-center justify-center overflow-hidden rounded-3xl px-6 pb-8 pt-6">
        {/* Layer 1: Balanced sky-blue, crisp white cloud, and lavender atmosphere */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 74% 58% at 50% 22%, rgba(255,255,255,0.68) 0%, rgba(196,225,255,0.34) 36%, rgba(154,192,255,0.18) 60%, transparent 84%), radial-gradient(ellipse 52% 48% at 88% 76%, rgba(146,122,255,0.28) 0%, transparent 72%), radial-gradient(ellipse 46% 42% at 10% 78%, rgba(126,184,255,0.24) 0%, transparent 74%)",
          }}
        />

        {/* Layer 2: Soft distant blue mountain scenery & white clouds */}
        <img
          src="/assets/decorative/mountain-clouds.png"
          alt=""
          aria-hidden="true"
          className="animate-blow-mountain-parallax pointer-events-none absolute bottom-16 left-1/2 w-[94%] max-w-[940px] object-contain opacity-62 dark:opacity-26"
          draggable={false}
        />

        {/* Layer 3: Balanced blue-purple flowing energy waves */}
        <img
          src="/assets/decorative/energy-wave.png"
          alt=""
          aria-hidden="true"
          className="animate-blow-wave-drift pointer-events-none absolute -left-14 top-16 w-72 opacity-52 dark:opacity-38"
          draggable={false}
        />
        <img
          src="/assets/decorative/energy-wave.png"
          alt=""
          aria-hidden="true"
          className="animate-blow-wave-drift pointer-events-none absolute -right-14 top-8 w-72 -scale-x-100 opacity-50 dark:opacity-36"
          style={{ animationDelay: "-5s" }}
          draggable={false}
        />

        {/* Layer 4: Subtle drifting glowing cloud particles */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {HERO_PARTICLES.map((p, i) => (
            <span
              key={i}
              className="animate-blow-particle absolute rounded-full"
              style={{
                left: p.left,
                top: p.top,
                width: p.size,
                height: p.size,
                background: i % 2 === 0 ? "#ffffff" : "rgba(182, 224, 255, 0.95)",
                boxShadow: "0 0 10px rgba(255,255,255,0.9), 0 0 14px rgba(124,99,240,0.28)",
                ["--p-dur" as string]: p.dur,
                ["--p-delay" as string]: p.delay,
              }}
            />
          ))}
        </div>

        {/* Center Hero Mascot + Floating Holographic Cards */}
        <div className="relative z-10 flex w-full max-w-[820px] items-center justify-center pb-4 pt-6 min-h-[280px] sm:min-h-[310px] lg:min-h-[330px]">
          {/* Subtle supplied holographic panels depth accent */}
          <img
            src="/assets/decorative/holo-panels.png"
            alt=""
            aria-hidden="true"
            className="animate-blow-float-slow pointer-events-none absolute left-1/2 top-1/2 hidden w-[460px] -translate-x-1/2 -translate-y-1/2 object-contain opacity-20 md:block"
            draggable={false}
          />

          {/* Left Floating Holographic Cards */}
          <motion.div
            animate={{ y: [0, -10, 0], rotate: [-8, -5, -8] }}
            transition={{ duration: 4.9, repeat: Infinity, ease: "easeInOut" }}
            className="glass-holo-tile absolute left-4 top-6 hidden h-16 w-22 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400/58 via-blue-500/48 to-indigo-500/46 text-white md:flex lg:left-12"
          >
            <Code2 className="h-7 w-7 drop-shadow-[0_2px_8px_rgba(255,255,255,0.65)]" />
          </motion.div>

          <motion.div
            animate={{ y: [0, 9, 0], rotate: [4, 7, 4] }}
            transition={{ duration: 5.8, repeat: Infinity, ease: "easeInOut", delay: 0.35 }}
            className="glass-holo-tile absolute bottom-8 left-8 hidden h-18 w-26 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500/54 via-indigo-500/48 to-violet-500/48 text-white md:flex lg:left-16"
          >
            <Folder className="h-8 w-8 drop-shadow-[0_2px_8px_rgba(255,255,255,0.65)]" />
          </motion.div>

          {/* BLOW Hero Mascot — seamlessly flies out to bottom floating companion when a task runs */}
          <AnimatePresence mode="wait">
            {!companionActive ? (
              <motion.div
                key="hero-mascot-slot"
                initial={{ opacity: 0, y: 120, scale: 0.72 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 180, scale: 0.62 }}
                transition={{ type: "spring", stiffness: 120, damping: 18 }}
                className="flex items-center justify-center"
              >
                <BlowMascot state={mascotState} size="hero" showRing showAura />
              </motion.div>
            ) : (
              <motion.div
                key="hero-mascot-flying-placeholder"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.3 }}
                className="flex h-48 flex-col items-center justify-center gap-3 text-center"
              >
                <div className="relative flex h-24 w-24 items-center justify-center">
                  <span className="animate-blow-spin-slow absolute inset-0 rounded-full border border-dashed border-blue-400/55" />
                  <span className="animate-blow-spin-reverse absolute inset-3 rounded-full border border-violet-400/45" />
                  <span className="h-3 w-3 rounded-full bg-gradient-to-br from-sky-400 to-violet-500 shadow-[0_0_16px_rgba(124,99,240,0.55)]" />
                </div>
                <span className="text-xs font-semibold tracking-wide" style={{ color: "var(--text-secondary)" }}>
                  BLOW is flying below to assist with your task
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Right Floating Holographic Cards */}
          <motion.div
            animate={{ y: [0, -11, 0], rotate: [7, 4, 7] }}
            transition={{ duration: 4.6, repeat: Infinity, ease: "easeInOut", delay: 0.2 }}
            className="glass-holo-tile absolute right-5 top-6 hidden h-18 w-26 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400/56 via-blue-500/48 to-indigo-600/46 text-white md:flex lg:right-12"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white/90 bg-white/15 shadow-[0_0_14px_rgba(255,255,255,0.45)]">
              <Check className="h-5 w-5" />
            </div>
          </motion.div>

          <motion.div
            animate={{ y: [0, 9, 0], rotate: [-4, -7, -4] }}
            transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut", delay: 0.65 }}
            className="glass-holo-tile absolute bottom-8 right-10 hidden h-16 w-22 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500/54 via-violet-500/48 to-purple-500/42 text-white md:flex lg:right-20"
          >
            <BarChart3 className="h-7 w-7 drop-shadow-[0_2px_8px_rgba(255,255,255,0.65)]" />
          </motion.div>
        </div>

        {/* Heading & Subtitle */}
        <div className="relative z-10 mt-1 flex flex-col items-center text-center">
          <div className="flex items-center gap-4">
            <div className="blow-wave-bars" aria-hidden="true">
              <span style={{ height: 11, animationDelay: "0s" }} />
              <span style={{ height: 20, animationDelay: "0.2s" }} />
              <span style={{ height: 26, animationDelay: "0.35s" }} />
              <span style={{ height: 16, animationDelay: "0.5s" }} />
              <span style={{ height: 10, animationDelay: "0.65s" }} />
            </div>
            <h1
              className="text-4xl font-extrabold tracking-tight md:text-[46px] md:leading-tight"
              style={{ color: "var(--text-primary)" }}
            >
              Hi, I&apos;m <span className="blow-title-gradient font-black italic tracking-normal">BLOW</span>
            </h1>
            <div className="blow-wave-bars" aria-hidden="true">
              <span style={{ height: 10, animationDelay: "0.1s" }} />
              <span style={{ height: 16, animationDelay: "0.25s" }} />
              <span style={{ height: 26, animationDelay: "0.4s" }} />
              <span style={{ height: 20, animationDelay: "0.55s" }} />
              <span style={{ height: 11, animationDelay: "0.7s" }} />
            </div>
          </div>
          <p className="mt-1 text-sm font-semibold tracking-wide md:text-[15px]" style={{ color: "var(--text-secondary)" }}>
            Your autonomous AI agent for Windows
          </p>
        </div>

        {/* Large AI Input Bar */}
        <div className="relative z-10 mt-5 w-full max-w-[680px]">
          <AIInputBar onSubmit={onSubmit} onToggleVoice={onToggleVoice} />

          {/* Mode selector pills */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
            {MODES.map((m) => {
              const selected = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setMode(m.id);
                    if (m.id === "background") onRefreshWindows();
                  }}
                  className={`rounded-full px-3.5 py-1 text-[11px] font-semibold backdrop-blur-md transition-all ${
                    selected ? "blow-gradient-btn" : "border hover:bg-white/80 dark:hover:bg-white/15"
                  }`}
                  style={
                    !selected
                      ? {
                          background: "var(--pill-bg)",
                          borderColor: "var(--glass-border)",
                          color: "var(--text-primary)",
                        }
                      : undefined
                  }
                >
                  {m.label}
                </button>
              );
            })}

            {mode === "background" && (
              <div className="flex items-center gap-1">
                <select
                  value={targetApp}
                  onChange={(e) => setTargetApp(e.target.value)}
                  className="max-w-[200px] rounded-full border px-2.5 py-1 text-[11px] font-medium backdrop-blur-md outline-none"
                  style={{
                    background: "var(--input-bg)",
                    borderColor: "var(--glass-border)",
                    color: "var(--text-primary)",
                  }}
                >
                  {windows.length === 0 ? (
                    <option value="">No open apps found</option>
                  ) : (
                    windows.map((w) => (
                      <option key={`${w.pid}-${w.exe}`} value={w.exe}>
                        {w.exe} — {w.title}
                      </option>
                    ))
                  )}
                </select>
                <button
                  type="button"
                  onClick={onRefreshWindows}
                  title="Refresh running windows"
                  className="flex h-6 w-6 items-center justify-center rounded-full border backdrop-blur-md hover:bg-white/70"
                  style={{
                    background: "var(--pill-bg)",
                    borderColor: "var(--glass-border)",
                    color: "var(--text-primary)",
                  }}
                >
                  <RefreshCw className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>

          {(transcript?.text || activityNote || errorMessage) && (
            <div
              className="mt-2.5 flex items-center justify-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium backdrop-blur-md"
              style={{
                background: errorMessage ? "rgba(244,63,94,0.14)" : "var(--pill-bg)",
                borderColor: errorMessage ? "rgba(244,63,94,0.4)" : "var(--glass-border)",
                color: errorMessage ? "#be123c" : "var(--text-primary)",
              }}
            >
              <span className="truncate">
                {errorMessage
                  ? errorMessage
                  : `${activityNote ? `${activityNote} · ` : ""}${
                      transcript?.text
                        ? `${transcript.role === "user" ? "You" : "BLOW"}: ${transcript.text}`
                        : ""
                    }`}
              </span>
            </div>
          )}
        </div>

        {/* Six Quick Action Cards */}
        <div
          className={`relative z-10 mt-6 grid w-full max-w-[920px] grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6 ${
            companionActive ? "pb-16" : ""
          }`}
        >
          {quickActions.map((action, i) => (
            <QuickActionCard
              key={action.title}
              title={action.title}
              icon={action.icon}
              accent={action.accent}
              glow={action.glow}
              delay={i * 0.04}
              onClick={() => {
                if (!action.prompt) {
                  setActiveTab("apps");
                } else {
                  setPrompt(action.prompt);
                }
              }}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
