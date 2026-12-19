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

const STATE_BACKDROP: Record<MascotState, string> = {
  idle: "linear-gradient(155deg, rgba(120,196,255,0.52) 0%, rgba(200,228,255,0.42) 58%, rgba(168,188,255,0.48) 100%)",
  thinking: "linear-gradient(155deg, rgba(134,158,255,0.55) 0%, rgba(182,168,255,0.44) 60%, rgba(114,209,255,0.45) 100%)",
  planning: "linear-gradient(155deg, rgba(96,204,255,0.56) 0%, rgba(142,190,255,0.48) 60%, rgba(166,158,255,0.45) 100%)",
  executing: "linear-gradient(155deg, rgba(56,189,248,0.58) 0%, rgba(99,102,241,0.46) 58%, rgba(168,85,247,0.44) 100%)",
  completed: "linear-gradient(155deg, rgba(52,211,153,0.48) 0%, rgba(56,189,248,0.44) 62%, rgba(165,180,252,0.42) 100%)",
  error: "linear-gradient(155deg, rgba(251,113,133,0.48) 0%, rgba(244,63,94,0.3) 100%)",
  paused: "linear-gradient(155deg, rgba(148,163,184,0.45) 0%, rgba(203,213,225,0.35) 100%)",
};

export function AgentStateCard({ state, label, desc, active, onSelect }: AgentStateCardProps) {
  return (
    <motion.button
      type="button"
      onClick={onSelect}
      whileHover={{ y: -3, scale: 1.02 }}
      whileTap={{ scale: 0.97 }}
      className={`glass-panel group relative flex flex-col items-center gap-1.5 overflow-hidden rounded-2xl p-2 text-center ${
        active
          ? "!border-cyan-300 ring-2 ring-cyan-400/90 shadow-[0_12px_28px_rgba(15,217,245,0.38),0_0_20px_rgba(37,120,255,0.28)]"
          : "hover:!border-cyan-200/80 hover:shadow-[0_10px_22px_rgba(20,85,240,0.2)]"
      }`}
      style={{
        background: active ? "var(--surface-active)" : undefined,
      }}
    >
      {active && (
        <span
          aria-hidden="true"
          className="absolute right-2 top-2 z-20 h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_10px_#0fd9f5]"
        />
      )}

      <div
        className="relative flex h-[74px] w-full items-center justify-center overflow-hidden rounded-xl border border-white/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]"
        style={{ background: STATE_BACKDROP[state] }}
      >
        <BlowMascot state={state} size="sm" showAura={active} />
      </div>
      <div className="relative z-10 text-xs font-bold" style={{ color: "var(--text-primary)" }}>
        {label}
      </div>
      <div className="relative z-10 text-[10px] font-medium leading-tight" style={{ color: "var(--text-muted)" }}>
        {desc}
      </div>
    </motion.button>
  );
}
