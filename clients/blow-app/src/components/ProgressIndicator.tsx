import { motion } from "framer-motion";

interface ProgressIndicatorProps {
  value: number;
  label?: string;
  showPercent?: boolean;
  heightClass?: string;
}

export function ProgressIndicator({
  value,
  label,
  showPercent = true,
  heightClass = "h-2.5",
}: ProgressIndicatorProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));

  return (
    <div className="flex w-full items-center gap-3">
      <div
        className={`relative flex-1 overflow-hidden rounded-full border ${heightClass}`}
        style={{
          background: "rgba(21, 94, 239, 0.12)",
          borderColor: "var(--glass-border)",
        }}
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? "Task progress"}
      >
        <motion.div
          className="animate-blow-progress h-full rounded-full shadow-[0_0_14px_rgba(22,217,245,0.5)]"
          initial={false}
          animate={{ width: `${clamped}%` }}
          transition={{ type: "spring", stiffness: 120, damping: 20 }}
        />
      </div>
      {showPercent && (
        <span
          className="min-w-[38px] text-right text-sm font-bold tabular-nums"
          style={{ color: "var(--blow-primary)" }}
        >
          {clamped}%
        </span>
      )}
    </div>
  );
}
