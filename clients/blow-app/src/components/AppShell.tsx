import { AnimatePresence, motion } from "framer-motion";
import { useBlowStore } from "../store/useBlowStore";
import { AgentActivityPanel } from "./AgentActivityPanel";
import { AgentPage } from "./AgentPage";
import { AppsPage } from "./AppsPage";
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

export function AppShell({
  onSubmit,
  onToggleVoice,
  onCancel,
  onPauseToggle,
  onRefreshWindows,
}: AppShellProps) {
  const activeTab = useBlowStore((s) => s.activeTab);
  const status = useBlowStore((s) => s.status);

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
      {/* Subtle full-window ambient clouds & energy glow */}
      <div
        className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full blur-3xl opacity-50 dark:opacity-30"
        style={{ background: "radial-gradient(circle, rgba(22,217,245,0.45), transparent 70%)" }}
      />
      <div
        className="pointer-events-none absolute -bottom-24 right-10 h-96 w-96 rounded-full blur-3xl opacity-45 dark:opacity-30"
        style={{ background: "radial-gradient(circle, rgba(134,98,255,0.42), transparent 70%)" }}
      />

      <div className="relative z-10 flex h-full w-full flex-col overflow-hidden" style={{ background: "var(--bg-shell)" }}>
        <TitleBar />

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <Sidebar />

          <main className="flex min-w-0 flex-1 overflow-hidden">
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
                    onCancel={onCancel}
                    onPauseToggle={onPauseToggle}
                    onRefreshWindows={onRefreshWindows}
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
          </main>
        </div>
      </div>
    </div>
  );
}
