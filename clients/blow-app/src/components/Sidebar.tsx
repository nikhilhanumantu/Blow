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
    <aside className="glass-sidebar relative flex w-[216px] shrink-0 flex-col justify-between overflow-hidden px-3.5 py-4">
      {/* Subtle atmospheric sidebar top sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-32"
        style={{
          background:
            "radial-gradient(ellipse 90% 80% at 30% 0%, rgba(15,217,245,0.22), transparent 75%)",
        }}
      />

      <div className="relative z-10 flex flex-col gap-3">
        <button
          type="button"
          onClick={() => setActiveTab("home")}
          className="flex items-center gap-2 rounded-xl px-1 py-1 text-left transition hover:scale-[1.02] hover:opacity-95"
        >
          <img
            src="/assets/logo/blow-logo.png"
            alt="BLOW"
            className="h-10 w-auto object-contain drop-shadow-[0_4px_12px_rgba(20,85,240,0.28)]"
            draggable={false}
          />
        </button>

        <button
          type="button"
          onClick={resetNewTask}
          className="blow-gradient-btn flex h-10 w-full items-center justify-center gap-2 rounded-xl text-sm font-bold"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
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
                className={`relative flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm transition-all ${
                  active
                    ? "font-bold shadow-[0_8px_20px_rgba(20,85,240,0.16),0_0_12px_rgba(15,217,245,0.18)]"
                    : "font-semibold hover:bg-white/45 dark:hover:bg-white/10"
                }`}
                style={{
                  background: active ? "var(--surface-active)" : "transparent",
                  color: active ? "var(--blow-primary)" : "var(--text-secondary)",
                  border: active ? "1px solid var(--glass-border-cyan)" : "1px solid transparent",
                }}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-gradient-to-b from-cyan-400 to-blue-600 shadow-[0_0_10px_#0fd9f5]"
                  />
                )}
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Atmospheric mountain/clouds backdrop */}
      <img
        src="/assets/decorative/mountain-clouds.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute bottom-12 left-0 right-0 w-full object-contain opacity-62 dark:opacity-25"
        draggable={false}
      />

      <div className="relative z-10 flex flex-col gap-2 border-t pt-3" style={{ borderColor: "var(--divider)" }}>
        <button
          type="button"
          onClick={() => setActiveTab("settings")}
          className={`relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-all ${
            activeTab === "settings"
              ? "font-bold shadow-[0_8px_20px_rgba(20,85,240,0.16)]"
              : "font-semibold hover:bg-white/45 dark:hover:bg-white/10"
          }`}
          style={{
            background: activeTab === "settings" ? "var(--surface-active)" : "transparent",
            color: activeTab === "settings" ? "var(--blow-primary)" : "var(--text-secondary)",
            border: activeTab === "settings" ? "1px solid var(--glass-border-cyan)" : "1px solid transparent",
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
