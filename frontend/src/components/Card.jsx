export function Card({ title, action, children, className = "" }) {
  return (
    <div className={`rounded-2xl bg-white p-5 shadow-card ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-base font-semibold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </div>
  );
}

export function Empty({ text }) {
  return (
    <div className="flex h-48 items-center justify-center text-center text-sm text-slate-400">
      {text}
    </div>
  );
}

export function ErrorBox({ title, message, onRetry }) {
  return (
    <div className="flex flex-col items-center rounded-2xl bg-white p-10 text-center shadow-card">
      <p className="font-medium">{title}</p>
      <p className="mt-1 text-sm text-slate-500">{message}</p>
      <button
        onClick={onRetry}
        className="mt-4 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
      >
        Try again
      </button>
    </div>
  );
}