import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";

interface QuickActionCardProps {
  title: string;
  icon: LucideIcon;
  onClick: () => void;
  delay?: number;
}

export function QuickActionCard({ title, icon: Icon, onClick, delay = 0 }: QuickActionCardProps) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay }}
      whileHover={{ y: -3, scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      className="glass-panel group flex flex-col items-center justify-center gap-2 rounded-2xl px-2.5 py-3.5 text-center transition-all hover:border-cyan-400/65 hover:shadow-[0_12px_28px_rgba(40,123,255,0.22)]"
    >
      <div
        className="flex h-9 w-9 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-110"
        style={{
          background: "linear-gradient(135deg, rgba(40,123,255,0.14), rgba(134,98,255,0.14))",
          color: "var(--blow-primary)",
        }}
      >
        <Icon className="h-4.5 w-4.5" />
      </div>
      <span
        className="text-xs font-semibold leading-tight"
        style={{ color: "var(--text-primary)" }}
      >
        {title}
      </span>
    </motion.button>
  );
}
