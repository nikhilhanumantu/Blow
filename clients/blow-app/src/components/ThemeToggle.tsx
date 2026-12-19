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
      className={`group flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-all ${
        compact ? "justify-center" : "w-full justify-between"
      }`}
      style={{
        background: "var(--pill-bg)",
        borderColor: "var(--glass-border)",
        color: "var(--text-secondary)",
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
            ? "linear-gradient(135deg, #287bff, #8662ff)"
            : "rgba(21, 94, 239, 0.16)",
        }}
      >
        <span
          className={`h-4 w-4 rounded-full bg-white shadow transition-transform duration-200 ${
            isDark ? "translate-x-4" : "translate-x-0"
          }`}
        />
      </span>
    </button>
  );
}
