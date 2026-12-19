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
  heightClass = "h-3",
}: ProgressIndicatorProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));

  return (
    <div className="flex w-full items-center gap-3">
      <div
        className={`relative flex-1 overflow-hidden rounded-full border backdrop-blur-md ${heightClass}`}
        style={{
          background: "rgba(18, 66, 184, 0.16)",
          borderColor: "rgba(255, 255, 255, 0.72)",
          boxShadow: "inset 0 2px 6px rgba(15, 45, 130, 0.18)",
        }}
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? "Task progress"}
      >
        <motion.div
          className="animate-blow-progress h-full rounded-full shadow-[0_0_16px_rgba(15,217,245,0.75)]"
          initial={false}
          animate={{ width: `${clamped}%` }}
          transition={{ type: "spring", stiffness: 120, damping: 20 }}
        />
      </div>
      {showPercent && (
        <span
          className="min-w-[40px] text-right text-sm font-extrabold tabular-nums"
          style={{ color: "var(--blow-primary)" }}
        >
          {clamped}%
        </span>
      )}
    </div>
  );
}
