import {
  Bot,
  FolderOpen,
  History,
  Home,
  LayoutGrid,
  Plus,
  Settings,
} from "lucide-react";
import { useBlowStore } from "../store/useBlowStore";
import type { NavTab } from "../types";
import { ThemeToggle } from "./ThemeToggle";

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof Home }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "agent", label: "Agent", icon: Bot },
  { id: "history", label: "History", icon: History },
  { id: "files", label: "Files", icon: FolderOpen },
  { id: "apps", label: "Apps", icon: LayoutGrid },
];

export function Sidebar() {
  const activeTab = useBlowStore((s) => s.activeTab);
  const setActiveTab = useBlowStore((s) => s.setActiveTab);
  const resetNewTask = useBlowStore((s) => s.resetNewTask);

  return (
    <aside className="glass-sidebar relative flex w-[212px] shrink-0 flex-col justify-between overflow-hidden px-3.5 py-4">
      <div className="relative z-10 flex flex-col gap-3">
        <button
          type="button"
          onClick={() => setActiveTab("home")}
          className="flex items-center gap-2 px-1 py-1 text-left transition hover:opacity-90"
        >
          <img
            src="/assets/logo/blow-logo.png"
            alt="BLOW"
            className="h-9 w-auto object-contain"
            draggable={false}
          />
        </button>

        <button
          type="button"
          onClick={resetNewTask}
          className="blow-gradient-btn flex h-10 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold"
        >
          <Plus className="h-4 w-4" />
          New Task
        </button>

        <nav className="mt-1 flex flex-col gap-1" aria-label="Main navigation">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                  active ? "font-semibold shadow-sm" : "hover:bg-white/45 dark:hover:bg-white/10"
                }`}
                style={{
                  background: active ? "var(--surface-active)" : "transparent",
                  color: active ? "var(--blow-primary)" : "var(--text-secondary)",
                  border: active ? "1px solid var(--glass-border)" : "1px solid transparent",
                }}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Subtle mountain/cloud graphic matching Reference Image 1 */}
      <img
        src="/assets/decorative/mountain-clouds.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute bottom-10 left-0 right-0 w-full object-contain opacity-40 dark:opacity-20"
        draggable={false}
      />

      <div className="relative z-10 flex flex-col gap-2 pt-3 border-t" style={{ borderColor: "var(--divider)" }}>
        <button
          type="button"
          onClick={() => setActiveTab("settings")}
          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-all hover:bg-white/45 dark:hover:bg-white/10"
          style={{
            background: activeTab === "settings" ? "var(--surface-active)" : "transparent",
            color: activeTab === "settings" ? "var(--blow-primary)" : "var(--text-secondary)",
            border: activeTab === "settings" ? "1px solid var(--glass-border)" : "1px solid transparent",
          }}
        >
          <Settings className="h-4 w-4 shrink-0" />
          <span>Settings</span>
        </button>
        <ThemeToggle />
      </div>
    </aside>
  );
}
