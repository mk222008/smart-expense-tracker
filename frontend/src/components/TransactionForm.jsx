import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";

const inputClass =
  "w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100";

function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export default function TransactionForm({
  categories,
  initial,
  saving,
  onSubmit,
  onCancel,
}) {
  const [type, setType] = useState(initial?.type ?? "expense");
  const [categoryId, setCategoryId] = useState(initial?.category_id ?? "");
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [date, setDate] = useState(initial?.transaction_date ?? today());
  const [error, setError] = useState("");

  const options = useMemo(
    () => categories.filter((c) => c.type === type),
    [categories, type]
  );

  const changeType = (next) => {
    setType(next);
    setCategoryId(""); // categories are different for income and expense
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError("");
    const value = Number(amount);
    if (!categoryId) return setError("Please choose a category");
    if (!Number.isFinite(value) || value <= 0)
      return setError("Amount must be greater than 0");
    if (!/^\d+(\.\d{1,2})?$/.test(amount.trim()))
      return setError("Amount can have at most 2 decimal places");
    if (!date) return setError("Please choose a date");

    onSubmit({
      type,
      category_id: Number(categoryId),
      amount: value,
      description: description.trim() || null,
      transaction_date: date,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
        {["expense", "income"].map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => changeType(t)}
            className={`rounded-lg py-2 text-sm font-medium capitalize transition ${
              type === t
                ? t === "income"
                  ? "bg-white text-emerald-600 shadow-sm"
                  : "bg-white text-red-600 shadow-sm"
                : "text-slate-500"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium" htmlFor="tx-category">
          Category
        </label>
        <select
          id="tx-category"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className={inputClass}
        >
          <option value="">Select a category</option>
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-sm font-medium" htmlFor="tx-amount">
            Amount
          </label>
          <input
            id="tx-amount"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={inputClass}
            placeholder="0.00"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium" htmlFor="tx-date">
            Date
          </label>
          <input
            id="tx-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={inputClass}
          />
        </div>
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium" htmlFor="tx-desc">
          Description <span className="font-normal text-slate-400">(optional)</span>
        </label>
        <input
          id="tx-desc"
          type="text"
          maxLength={255}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className={inputClass}
          placeholder="e.g. Lunch with friends"
        />
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {initial ? "Save changes" : "Add transaction"}
        </button>
      </div>
    </form>
  );
}