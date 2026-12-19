import { Moon, Sun } from "lucide-react";
import { useBlowStore } from "../store/useBlowStore";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const theme = useBlowStore((s) => s.theme);
  const toggleTheme = useBlowStore((s) => s.toggleTheme);
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={`Switch to ${isDark ? "Light" : "Dark"} mode`}
      className={`group flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs font-semibold backdrop-blur-md transition-all hover:bg-white/75 dark:hover:bg-white/15 ${
        compact ? "justify-center" : "w-full justify-between"
      }`}
      style={{
        background: "var(--pill-bg)",
        borderColor: "var(--glass-border)",
        color: "var(--text-primary)",
      }}
    >
      {!compact && (
        <span className="flex items-center gap-2">
          {isDark ? <Moon className="h-3.5 w-3.5 text-cyan-300" /> : <Sun className="h-3.5 w-3.5 text-blue-600" />}
          {isDark ? "Dark Mode" : "Light Mode"}
        </span>
      )}
      <span
        className="relative flex h-5 w-9 items-center rounded-full p-0.5 transition-colors"
        style={{
          background: isDark
            ? "linear-gradient(135deg, #2578ff, #7c5cff)"
            : "linear-gradient(135deg, rgba(20,85,240,0.22), rgba(15,217,245,0.28))",
        }}
      >
        <span
          className={`h-4 w-4 rounded-full bg-white shadow-md transition-transform duration-200 ${
            isDark ? "translate-x-4" : "translate-x-0"
          }`}
        />
      </span>
    </button>
  );
}
