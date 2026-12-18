import { useState } from "react";
import { Loader2 } from "lucide-react";

const inputClass =
  "w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100 disabled:bg-slate-100 disabled:text-slate-500";

// initial: an existing budget (edit mode) or undefined (add mode)
// availableCategories: expense categories that don't have a budget yet this month
// overallTaken: true if this month already has an overall budget
export default function BudgetForm({
  initial,
  availableCategories,
  overallTaken,
  saving,
  onSubmit,
  onCancel,
}) {
  const isEdit = Boolean(initial);
  const [target, setTarget] = useState(
    isEdit ? (initial.category_id === null ? "overall" : String(initial.category_id)) : ""
  );
  const [amount, setAmount] = useState(isEdit ? String(initial.budget_amount) : "");
  const [error, setError] = useState("");

  const nothingToAdd = !isEdit && overallTaken && availableCategories.length === 0;

  const handleSubmit = (e) => {
    e.preventDefault();
    setError("");
    if (!target) return setError("Please choose what this budget is for");
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0)
      return setError("Amount must be greater than 0");
    if (!/^\d+(\.\d{1,2})?$/.test(amount.trim()))
      return setError("Amount can have at most 2 decimal places");

    onSubmit({
      category_id: target === "overall" ? null : Number(target),
      amount: value,
    });
  };

  if (nothingToAdd) {
    return (
      <div>
        <p className="text-sm text-slate-600">
          Every category and the overall budget already have a budget this month.
          Edit an existing one instead.
        </p>
        <div className="mt-6 flex justify-end">
          <button
            onClick={onCancel}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="mb-1 block text-sm font-medium" htmlFor="budget-target">
          Budget for
        </label>
        <select
          id="budget-target"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          disabled={isEdit}
          className={inputClass}
        >
          <option value="">Select...</option>
          {(isEdit || !overallTaken) && (
            <option value="overall">Overall (all spending)</option>
          )}
          {isEdit
            ? initial.category_id !== null && (
                <option value={initial.category_id}>{initial.category_name}</option>
              )
            : availableCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
        </select>
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium" htmlFor="budget-amount">
          Monthly limit
        </label>
        <input
          id="budget-amount"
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
          {isEdit ? "Save changes" : "Set budget"}
        </button>
      </div>
    </form>
  );
}