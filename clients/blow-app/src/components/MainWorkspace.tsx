import { motion } from "framer-motion";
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
import type { InputMode, MascotState } from "../types";
import { AIInputBar } from "./AIInputBar";
import { AgentStateCard } from "./AgentStateCard";
import { BlowMascot } from "./BlowMascot";
import { QuickActionCard } from "./QuickActionCard";
import { TaskExecutionPanel } from "./TaskExecutionPanel";

const MODES: { id: InputMode; label: string }[] = [
  { id: "dry-run", label: "Dry-run" },
  { id: "background", label: "Background" },
  { id: "drive", label: "Drive" },
  { id: "guide", label: "Guide" },
];

const AGENT_STATES: { state: MascotState; label: string; desc: string }[] = [
  { state: "idle", label: "Idle", desc: "Ready & Listening" },
  { state: "thinking", label: "Thinking", desc: "Analyzing..." },
  { state: "planning", label: "Planning", desc: "Creating Plan..." },
  { state: "executing", label: "Executing", desc: "Working on it..." },
  { state: "completed", label: "Completed", desc: "Task Done!" },
];

interface MainWorkspaceProps {
  onSubmit: () => void;
  onToggleVoice: () => void;
  onCancel: () => void;
  onPauseToggle: () => void;
  onRefreshWindows: () => void;
}

export function MainWorkspace({
  onSubmit,
  onToggleVoice,
  onCancel,
  onPauseToggle,
  onRefreshWindows,
}: MainWorkspaceProps) {
  const mascotState = useBlowStore((s) => s.mascotState);
  const setMascotPreviewState = useBlowStore((s) => s.setMascotPreviewState);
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
    { title: "Organize Files", icon: Folder, prompt: "Organize my Downloads folder by file type" },
    { title: "Open Apps", icon: LayoutGrid, prompt: "Open Notepad and arrange it on the right half" },
    { title: "Automate Task", icon: Zap, prompt: "Create a daily workflow checklist in my notes" },
    { title: "Browse Web", icon: Globe, prompt: "Open my browser and search for Windows productivity tips" },
    { title: "Write Code", icon: Code2, prompt: "Open my code editor and draft a Python automation script" },
    { title: "More Tools", icon: Sparkles, prompt: "" },
  ];

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3.5 overflow-y-auto blow-scroll p-3.5">
      {/* Hero Workspace Card */}
      <section className="glass-panel-strong relative flex flex-col items-center overflow-hidden rounded-3xl px-5 pb-5 pt-4">
        {/* Atmospheric backdrop layers */}
        <div
          className="pointer-events-none absolute inset-0 opacity-65 dark:opacity-35"
          style={{
            background:
              "radial-gradient(ellipse 70% 55% at 50% 28%, rgba(22,217,245,0.28), rgba(40,123,255,0.18) 48%, transparent 78%), linear-gradient(180deg, rgba(164,205,255,0.28) 0%, rgba(235,244,255,0.15) 60%, rgba(190,180,255,0.2) 100%)",
          }}
        />
        <img
          src="/assets/decorative/mountain-clouds.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute bottom-16 left-0 right-0 mx-auto w-[92%] max-w-[780px] object-contain opacity-35 dark:opacity-18"
          draggable={false}
        />
        <img
          src="/assets/decorative/energy-wave.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 top-6 w-52 opacity-40 blur-[0.5px] dark:opacity-30"
          draggable={false}
        />

        {/* Mascot + Floating Holographic Cards */}
        <div className="relative z-10 flex w-full max-w-[660px] items-center justify-center py-2">
          {/* Left Floating Holo Cards */}
          <motion.div
            animate={{ y: [0, -8, 0] }}
            transition={{ duration: 5.2, repeat: Infinity, ease: "easeInOut" }}
            className="glass-panel absolute left-4 top-2 hidden h-12 w-16 -rotate-6 items-center justify-center rounded-xl border-cyan-300/70 bg-gradient-to-br from-blue-500/45 to-cyan-400/35 text-white shadow-[0_0_24px_rgba(22,217,245,0.38)] md:flex"
          >
            <Code2 className="h-5 w-5" />
          </motion.div>
          <motion.div
            animate={{ y: [0, 7, 0] }}
            transition={{ duration: 6.1, repeat: Infinity, ease: "easeInOut", delay: 0.4 }}
            className="glass-panel absolute bottom-4 left-10 hidden h-14 w-20 rotate-3 items-center justify-center rounded-xl border-cyan-300/70 bg-gradient-to-br from-indigo-500/40 to-blue-400/35 text-white shadow-[0_0_22px_rgba(40,123,255,0.35)] md:flex"
          >
            <Folder className="h-6 w-6" />
          </motion.div>

          {/* Hero Mascot */}
          <BlowMascot state={mascotState} size="hero" showRing showAura />

          {/* Right Floating Holo Cards */}
          <motion.div
            animate={{ y: [0, -9, 0] }}
            transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut", delay: 0.2 }}
            className="glass-panel absolute right-6 top-4 hidden h-14 w-20 rotate-6 items-center justify-center rounded-xl border-cyan-300/75 bg-gradient-to-br from-cyan-400/45 to-blue-500/40 text-white shadow-[0_0_26px_rgba(22,217,245,0.45)] md:flex"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white/80">
              <Check className="h-4 w-4" />
            </div>
          </motion.div>
          <motion.div
            animate={{ y: [0, 8, 0] }}
            transition={{ duration: 5.7, repeat: Infinity, ease: "easeInOut", delay: 0.7 }}
            className="glass-panel absolute bottom-3 right-12 hidden h-12 w-16 -rotate-3 items-center justify-center rounded-xl border-violet-300/70 bg-gradient-to-br from-blue-500/40 to-violet-500/40 text-white shadow-[0_0_22px_rgba(134,98,255,0.35)] md:flex"
          >
            <BarChart3 className="h-5 w-5" />
          </motion.div>
        </div>

        {/* Heading with side wave bars */}
        <div className="relative z-10 mt-1 flex flex-col items-center text-center">
          <div className="flex items-center gap-3.5">
            <div className="blow-wave-bars" aria-hidden="true">
              <span style={{ height: 10, animationDelay: "0s" }} />
              <span style={{ height: 18, animationDelay: "0.2s" }} />
              <span style={{ height: 22, animationDelay: "0.35s" }} />
              <span style={{ height: 14, animationDelay: "0.5s" }} />
              <span style={{ height: 9, animationDelay: "0.65s" }} />
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl" style={{ color: "var(--text-primary)" }}>
              Hi, I&apos;m <span className="blow-title-gradient italic">BLOW</span>
            </h1>
            <div className="blow-wave-bars" aria-hidden="true">
              <span style={{ height: 9, animationDelay: "0.1s" }} />
              <span style={{ height: 14, animationDelay: "0.25s" }} />
              <span style={{ height: 22, animationDelay: "0.4s" }} />
              <span style={{ height: 18, animationDelay: "0.55s" }} />
              <span style={{ height: 10, animationDelay: "0.7s" }} />
            </div>
          </div>
          <p className="mt-1 text-sm font-medium" style={{ color: "var(--text-secondary)" }}>
            Your autonomous AI agent for Windows
          </p>
        </div>

        {/* AI Input Bar */}
        <div className="relative z-10 mt-4 w-full max-w-[650px]">
          <AIInputBar onSubmit={onSubmit} onToggleVoice={onToggleVoice} />

          {/* Mode bar */}
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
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
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-all ${
                    selected ? "blow-gradient-btn" : "border hover:bg-white/60 dark:hover:bg-white/10"
                  }`}
                  style={
                    !selected
                      ? {
                          background: "var(--pill-bg)",
                          borderColor: "var(--glass-border)",
                          color: "var(--text-secondary)",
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
                  className="max-w-[200px] rounded-full border px-2.5 py-1 text-[11px] outline-none"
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
                  className="flex h-6 w-6 items-center justify-center rounded-full border hover:bg-white/50"
                  style={{ borderColor: "var(--glass-border)", color: "var(--text-secondary)" }}
                >
                  <RefreshCw className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>

          {(transcript?.text || activityNote || errorMessage) && (
            <div
              className="mt-2.5 flex items-center justify-center gap-2 rounded-xl border px-3 py-1.5 text-xs"
              style={{
                background: errorMessage ? "rgba(244,63,94,0.12)" : "var(--pill-bg)",
                borderColor: errorMessage ? "rgba(244,63,94,0.35)" : "var(--glass-border)",
                color: errorMessage ? "#e11d48" : "var(--text-secondary)",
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

        {/* 6 Quick Action Cards */}
        <div className="relative z-10 mt-4 grid w-full grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {quickActions.map((action, i) => (
            <QuickActionCard
              key={action.title}
              title={action.title}
              icon={action.icon}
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

      {/* Bottom Row: Agent States & Animations + Task Execution (Live) */}
      <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-12">
        <section className="glass-panel-strong flex flex-col gap-3 rounded-2xl p-4 xl:col-span-7">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-blue-600 dark:text-cyan-400" />
              <h3 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                Agent States &amp; Animations
              </h3>
            </div>
            <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              Click to preview state
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {AGENT_STATES.map((item) => (
              <AgentStateCard
                key={item.state}
                state={item.state}
                label={item.label}
                desc={item.desc}
                active={mascotState === item.state}
                onSelect={() => setMascotPreviewState(item.state)}
              />
            ))}
          </div>
        </section>

        <div className="xl:col-span-5">
          <TaskExecutionPanel onCancel={onCancel} onPauseToggle={onPauseToggle} />
        </div>
      </div>
    </div>
  );
}
