import { motion } from "framer-motion";
import type { MascotState } from "../types";
import { BlowMascot } from "./BlowMascot";

interface AgentStateCardProps {
  state: MascotState;
  label: string;
  desc: string;
  active: boolean;
  onSelect: () => void;
}

export function AgentStateCard({ state, label, desc, active, onSelect }: AgentStateCardProps) {
  return (
    <motion.button
      type="button"
      onClick={onSelect}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
      className={`flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center transition-all ${
        active
          ? "ring-2 ring-cyan-400 shadow-[0_10px_24px_rgba(22,217,245,0.28)]"
          : "hover:border-blue-400/50"
      }`}
      style={{
        background: active ? "var(--surface-active)" : "var(--glass-bg)",
        borderColor: active ? "rgba(22,217,245,0.75)" : "var(--glass-border)",
      }}
    >
      <div className="flex h-16 w-full items-center justify-center rounded-xl bg-gradient-to-b from-blue-100/60 to-violet-100/35 dark:from-blue-900/35 dark:to-violet-900/20">
        <BlowMascot state={state} size="sm" showAura={active} />
      </div>
      <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
        {label}
      </div>
      <div className="text-[10px] leading-tight" style={{ color: "var(--text-muted)" }}>
        {desc}
      </div>
    </motion.button>
  );
}
