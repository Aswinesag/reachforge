import { cn } from "@/lib/utils";

interface ProgressProps {
  value: number;
  label?: string;
  className?: string;
}

export function Progress({ value, label, className }: ProgressProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));

  return (
    <div
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label ?? "Progress"}
      className={cn(
        "h-2 w-full overflow-hidden rounded-full border border-white/10 bg-[#111827]/80",
        className
      )}
    >
      <div
        className="h-full rounded-full bg-gradient-to-r from-[#d97736] to-[#f59e0b] transition-[width] duration-300 ease-out"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
