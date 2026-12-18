const COLORS = {
  ok: "bg-emerald-500",
  warning: "bg-amber-500",
  exceeded: "bg-red-500",
};

export default function ProgressBar({ percent, status }) {
  const width = Math.max(0, Math.min(100, percent));
  return (
    <div
      className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
      role="progressbar"
      aria-valuenow={Math.round(percent)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full rounded-full transition-all ${COLORS[status] ?? COLORS.ok}`}
        style={{ width: `${width}%` }}
      />
    </div>
  );
}