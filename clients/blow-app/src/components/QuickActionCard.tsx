import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";

interface QuickActionCardProps {
  title: string;
  icon: LucideIcon;
  onClick: () => void;
  delay?: number;
  accent?: string;
  glow?: string;
}

export function QuickActionCard({
  title,
  icon: Icon,
  onClick,
  delay = 0,
  accent = "linear-gradient(135deg, #2578ff 0%, #0fd9f5 100%)",
  glow = "rgba(15, 217, 245, 0.42)",
}: QuickActionCardProps) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay }}
      whileHover={{ y: -5, scale: 1.03 }}
      whileTap={{ scale: 0.97 }}
      className="glass-panel group relative flex flex-col items-center justify-center gap-2.5 overflow-hidden rounded-2xl px-3 py-4 text-center hover:border-blue-300/90 hover:shadow-[0_16px_34px_rgba(38,72,168,0.2),0_0_20px_rgba(124,99,240,0.2)]"
    >
      {/* Ambient hover radial sheen */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-8 left-1/2 h-20 w-24 -translate-x-1/2 rounded-full opacity-0 blur-xl transition-opacity duration-300 group-hover:opacity-75"
        style={{ background: glow }}
      />

      <div
        className="relative z-10 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/65 text-white transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-3"
        style={{
          background: accent,
          boxShadow: `0 10px 22px ${glow}, 0 1px 0 rgba(255,255,255,0.65) inset`,
        }}
      >
        <Icon className="h-6 w-6 drop-shadow-[0_2px_6px_rgba(0,20,80,0.25)]" />
      </div>
      <span
        className="relative z-10 text-xs font-bold leading-tight tracking-tight"
        style={{ color: "var(--text-primary)" }}
      >
        {title}
      </span>
    </motion.button>
  );
}
