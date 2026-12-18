// Change these two lines to switch currency everywhere in the app
const CURRENCY = "INR";
const LOCALE = "en-IN";

export function money(value) {
  return new Intl.NumberFormat(LOCALE, {
    style: "currency",
    currency: CURRENCY,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

// Short form for chart axes: 50K, 1.2L, etc.
export function moneyCompact(value) {
  return new Intl.NumberFormat(LOCALE, {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(Number(value) || 0);
}

export function monthLabel(year, month) {
  return new Date(year, month - 1, 1).toLocaleString("en-US", {
    month: "long",
    year: "numeric",
  });
}

// "2026-12" -> "Dec 26"
export function shortMonth(label) {
  const [y, m] = label.split("-").map(Number);
  const name = new Date(y, m - 1, 1).toLocaleString("en-US", { month: "short" });
  return `${name} ${String(y).slice(2)}`;
}

export function shiftMonth(year, month, delta) {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export function formatDate(isoDate) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}