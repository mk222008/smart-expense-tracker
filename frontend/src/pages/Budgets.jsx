import { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Trash2,
  XCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import api, { getErrorMessage } from "../api/client";
import Modal from "../components/Modal";
import ConfirmDialog from "../components/ConfirmDialog";
import BudgetForm from "../components/BudgetForm";
import ProgressBar from "../components/ProgressBar";
import Skeleton from "../components/Skeleton";
import { money, monthLabel, shiftMonth } from "../utils/format";

const STATUS_TEXT = {
  ok: "text-emerald-600",
  warning: "text-amber-600",
  exceeded: "text-red-600",
};

function BudgetCard({ budget, onEdit, onDelete, large = false }) {
  const remaining = Number(budget.remaining);
  return (
    <div className={`rounded-2xl bg-white p-5 shadow-card ${large ? "border-l-4 border-brand-500" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold">
            {budget.category_id === null ? "Overall budget" : budget.category_name}
          </p>
          <p className="text-xs text-slate-500">Limit {money(budget.budget_amount)}</p>
        </div>
        <div className="flex shrink-0">
          <button
            onClick={() => onEdit(budget)}
            aria-label="Edit budget"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            onClick={() => onDelete(budget)}
            aria-label="Delete budget"
            className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-4">
        <ProgressBar percent={budget.percent_used} status={budget.status} />
        <div className="mt-2 flex items-center justify-between text-sm">
          <span className={`font-semibold ${STATUS_TEXT[budget.status]}`}>
            {budget.percent_used.toFixed(1)}% used
          </span>
          <span className="text-slate-500">Spent {money(budget.spent)}</span>
        </div>
        <p className={`mt-1 text-xs ${remaining < 0 ? "font-medium text-red-600" : "text-slate-500"}`}>
          {remaining < 0
            ? `Over budget by ${money(Math.abs(remaining))}`
            : `${money(remaining)} remaining`}
        </p>
      </div>
    </div>
  );
}

export default function Budgets() {
  const now = new Date();
  const [period, setPeriod] = useState({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
  });
  const [categories, setCategories] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [formState, setFormState] = useState(null); // null | { initial? }
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Expense categories, loaded once
  useEffect(() => {
    api
      .get("/api/categories", { params: { type: "expense" } })
      .then((res) => setCategories(res.data))
      .catch((err) => toast.error(getErrorMessage(err, "Could not load categories")));
  }, []);

  // Budgets for the selected month
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    api
      .get("/api/budgets", { params: period })
      .then((res) => {
        if (cancelled) return;
        setData({
          ...res.data,
          budgets: res.data.budgets.map((b) => ({
            ...b,
            percent_used: Number(b.percent_used),
          })),
        });
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err, "Could not load budgets"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [period, reloadKey]);

  const reload = () => setReloadKey((k) => k + 1);
  const goMonth = (delta) => setPeriod((p) => shiftMonth(p.year, p.month, delta));

  const overall = data?.budgets.find((b) => b.category_id === null);
  const categoryBudgets = data?.budgets.filter((b) => b.category_id !== null) ?? [];
  const takenIds = new Set(categoryBudgets.map((b) => b.category_id));
  const availableCategories = categories.filter((c) => !takenIds.has(c.id));

  const handleSave = async (values) => {
    setSaving(true);
    try {
      await api.put("/api/budgets", { ...values, ...period });
      toast.success(formState.initial ? "Budget updated" : "Budget set");
      setFormState(null);
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save the budget"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleteBusy(true);
    try {
      await api.delete(`/api/budgets/${deleting.id}`);
      toast.success("Budget deleted");
      setDeleting(null);
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not delete the budget"));
    } finally {
      setDeleteBusy(false);
    }
  };

  const deleteName = deleting
    ? deleting.category_id === null
      ? "the overall budget"
      : `the ${deleting.category_name} budget`
    : "";

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Budgets</h1>
          <p className="mt-1 text-sm text-slate-500">
            Set monthly and category budgets and track your usage.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-xl bg-white p-1 shadow-card">
            <button
              onClick={() => goMonth(-1)}
              aria-label="Previous month"
              className="rounded-lg p-2 hover:bg-slate-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-36 text-center text-sm font-medium">
              {monthLabel(period.year, period.month)}
            </span>
            <button
              onClick={() => goMonth(1)}
              aria-label="Next month"
              className="rounded-lg p-2 hover:bg-slate-100"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <button
            onClick={() => setFormState({})}
            className="flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" />
            Set budget
          </button>
        </div>
      </div>

      <div className="mt-6">
        {loading && (
          <div className="space-y-4">
            <Skeleton className="h-16" />
            <Skeleton className="h-36" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-36" />
              ))}
            </div>
          </div>
        )}

        {!loading && error && (
          <div className="flex flex-col items-center rounded-2xl bg-white p-10 text-center shadow-card">
            <AlertCircle className="h-8 w-8 text-red-500" />
            <p className="mt-3 font-medium">Could not load budgets</p>
            <p className="mt-1 text-sm text-slate-500">{error}</p>
            <button
              onClick={reload}
              className="mt-4 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && data && (
          <div className="space-y-6">
            {/* Alerts */}
            {data.alerts.length > 0 && (
              <div className="space-y-2">
                {data.alerts.map((alert, i) => {
                  const exceeded = alert.status === "exceeded";
                  const Icon = exceeded ? XCircle : AlertTriangle;
                  return (
                    <div
                      key={i}
                      role="alert"
                      className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${
                        exceeded
                          ? "border-red-200 bg-red-50 text-red-800"
                          : "border-amber-200 bg-amber-50 text-amber-800"
                      }`}
                    >
                      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{alert.message}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Empty state */}
            {data.budgets.length === 0 && (
              <div className="rounded-2xl bg-white p-10 text-center shadow-card">
                <p className="font-medium">No budgets for this month</p>
                <p className="mt-1 text-sm text-slate-500">
                  Set an overall budget or a limit for a category to start tracking.
                </p>
                <button
                  onClick={() => setFormState({})}
                  className="mt-4 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  Set your first budget
                </button>
              </div>
            )}

            {/* Overall */}
            {overall && (
              <BudgetCard
                large
                budget={overall}
                onEdit={(b) => setFormState({ initial: b })}
                onDelete={setDeleting}
              />
            )}

            {/* Categories */}
            {categoryBudgets.length > 0 && (
              <div>
                <h2 className="mb-3 text-base font-semibold">Category budgets</h2>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {categoryBudgets.map((b) => (
                    <BudgetCard
                      key={b.id}
                      budget={b}
                      onEdit={(budget) => setFormState({ initial: budget })}
                      onDelete={setDeleting}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {formState && (
        <Modal
          title={formState.initial ? "Edit budget" : "Set budget"}
          onClose={() => !saving && setFormState(null)}
        >
          <BudgetForm
            initial={formState.initial}
            availableCategories={availableCategories}
            overallTaken={Boolean(overall)}
            saving={saving}
            onSubmit={handleSave}
            onCancel={() => setFormState(null)}
          />
        </Modal>
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete budget?"
          message={`This will remove ${deleteName} for ${monthLabel(period.year, period.month)}. Your transactions are not affected.`}
          loading={deleteBusy}
          onConfirm={handleDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}