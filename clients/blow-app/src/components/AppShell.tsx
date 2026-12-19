import { AnimatePresence, motion } from "framer-motion";
import { useBlowStore } from "../store/useBlowStore";
import { AgentActivityPanel } from "./AgentActivityPanel";
import { AgentPage } from "./AgentPage";
import { AppsPage } from "./AppsPage";
import { BlowFloatingCompanion } from "./BlowFloatingCompanion";
import { FilesPage } from "./FilesPage";
import { HistoryPage } from "./HistoryPage";
import { MainWorkspace } from "./MainWorkspace";
import { SettingsPage } from "./SettingsPage";
import { Sidebar } from "./Sidebar";
import { TitleBar } from "./TitleBar";

interface AppShellProps {
  onSubmit: () => void;
  onToggleVoice: () => void;
  onCancel: () => void;
  onPauseToggle: () => void;
  onRefreshWindows: () => void;
}

const AMBIENT_PARTICLES = [
  { left: "12%", top: "24%", size: 4, dur: "5.2s", delay: "0s" },
  { left: "28%", top: "68%", size: 4.5, dur: "6.4s", delay: "1.1s" },
  { left: "40%", top: "18%", size: 3.5, dur: "4.8s", delay: "0.7s" },
  { left: "58%", top: "76%", size: 4, dur: "5.8s", delay: "1.8s" },
  { left: "69%", top: "22%", size: 5, dur: "7.0s", delay: "0.4s" },
  { left: "82%", top: "62%", size: 4, dur: "5.5s", delay: "2.2s" },
];

export function AppShell({
  onSubmit,
  onToggleVoice,
  onCancel,
  onPauseToggle,
  onRefreshWindows,
}: AppShellProps) {
  const activeTab = useBlowStore((s) => s.activeTab);
  const status = useBlowStore((s) => s.status);
  const mascotState = useBlowStore((s) => s.mascotState);

  const isCompanionActive =
    status === "acting" ||
    status === "listening" ||
    status === "error" ||
    mascotState === "thinking" ||
    mascotState === "planning" ||
    mascotState === "executing" ||
    mascotState === "completed" ||
    mascotState === "error" ||
    mascotState === "paused";

  return (
    <div
      className={`relative flex h-full w-full flex-col overflow-hidden rounded-2xl border shadow-2xl ${
        status === "acting" ? "cursor-working" : ""
      }`}
      style={{
        background: "var(--bg-canvas)",
        borderColor: "var(--glass-border)",
      }}
    >
      {/* Layer 1: Soft balanced sky-blue, white cloud, and lavender atmospheric glows */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 68% 48% at 50% 8%, rgba(255,255,255,0.68) 0%, rgba(196,225,255,0.34) 40%, transparent 72%), radial-gradient(ellipse 46% 42% at 10% 16%, rgba(132,196,255,0.32) 0%, transparent 66%), radial-gradient(ellipse 56% 52% at 92% 84%, rgba(146,122,255,0.34) 0%, transparent 68%), radial-gradient(ellipse 46% 38% at 12% 90%, rgba(114,162,255,0.28) 0%, transparent 70%)",
        }}
      />

      {/* Layer 2: Soft drifting white clouds */}
      <div
        className="animate-blow-cloud-drift pointer-events-none absolute -left-20 top-8 h-52 w-[500px] rounded-full opacity-75 blur-3xl dark:opacity-15"
        style={{ background: "radial-gradient(ellipse, rgba(255,255,255,0.96), rgba(226,240,255,0.48) 55%, transparent 76%)" }}
      />
      <div
        className="animate-blow-cloud-drift pointer-events-none absolute right-[-60px] top-16 h-56 w-[520px] rounded-full opacity-70 blur-3xl dark:opacity-15"
        style={{
          background: "radial-gradient(ellipse, rgba(255,255,255,0.92), rgba(220,234,255,0.42) 55%, transparent 76%)",
          animationDelay: "-8s",
        }}
      />

      {/* Layer 3: Distant atmospheric blue mountains */}
      <img
        src="/assets/decorative/mountain-clouds.png"
        alt=""
        aria-hidden="true"
        className="animate-blow-mountain-parallax pointer-events-none absolute -bottom-10 left-1/2 w-[112%] max-w-[1380px] object-contain opacity-45 dark:opacity-18"
        draggable={false}
      />

      {/* Layer 4: Balanced blue-purple flowing waves */}
      <img
        src="/assets/decorative/energy-wave.png"
        alt=""
        aria-hidden="true"
        className="animate-blow-wave-drift pointer-events-none absolute -left-16 bottom-6 w-[430px] opacity-42 blur-[0.4px] dark:opacity-30"
        draggable={false}
      />
      <img
        src="/assets/decorative/energy-wave.png"
        alt=""
        aria-hidden="true"
        className="animate-blow-wave-drift pointer-events-none absolute -right-20 top-14 w-[410px] -scale-x-100 rotate-6 opacity-38 blur-[0.4px] dark:opacity-26"
        style={{ animationDelay: "-6s" }}
        draggable={false}
      />

      {/* Layer 5: Subtle glowing cloud particles */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {AMBIENT_PARTICLES.map((p, i) => (
          <span
            key={i}
            className="animate-blow-particle absolute rounded-full"
            style={{
              left: p.left,
              top: p.top,
              width: p.size,
              height: p.size,
              background: i % 2 === 0 ? "#ffffff" : "rgba(182, 224, 255, 0.95)",
              boxShadow: "0 0 10px rgba(255,255,255,0.9), 0 0 16px rgba(124,99,240,0.3)",
              ["--p-dur" as string]: p.dur,
              ["--p-delay" as string]: p.delay,
            }}
          />
        ))}
      </div>

      {/* Main frosted translucent three-column application shell */}
      <div className="relative z-10 flex h-full w-full flex-col overflow-hidden" style={{ background: "var(--bg-shell)" }}>
        <TitleBar />

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <Sidebar />

          <main className="relative flex min-w-0 flex-1 overflow-hidden">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="flex min-w-0 flex-1 overflow-hidden"
              >
                {activeTab === "home" && (
                  <MainWorkspace
                    onSubmit={onSubmit}
                    onToggleVoice={onToggleVoice}
                    onRefreshWindows={onRefreshWindows}
                    companionActive={isCompanionActive}
                  />
                )}
                {activeTab === "agent" && (
                  <AgentPage onCancel={onCancel} onPauseToggle={onPauseToggle} />
                )}
                {activeTab === "history" && <HistoryPage />}
                {activeTab === "files" && <FilesPage />}
                {activeTab === "apps" && <AppsPage onRefreshWindows={onRefreshWindows} />}
                {activeTab === "settings" && <SettingsPage />}
              </motion.div>
            </AnimatePresence>

            <div className="hidden lg:flex">
              <AgentActivityPanel />
            </div>

            {/* BLOW Floating Skydiving AI Companion — flies near bottom while executing/controlling Windows */}
            <BlowFloatingCompanion
              visible={isCompanionActive}
              onCancel={onCancel}
              onPauseToggle={onPauseToggle}
            />
          </main>
        </div>
      </div>
    </div>
  );
}
