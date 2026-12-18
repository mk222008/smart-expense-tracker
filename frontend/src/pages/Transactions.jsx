import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import api, { getErrorMessage } from "../api/client";
import Modal from "../components/Modal";
import ConfirmDialog from "../components/ConfirmDialog";
import TransactionForm from "../components/TransactionForm";
import Skeleton from "../components/Skeleton";
import { formatDate, money } from "../utils/format";

const PAGE_SIZE = 10;

const inputClass =
  "rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100";

const EMPTY_FILTERS = {
  search: "",
  type: "",
  category_id: "",
  start_date: "",
  end_date: "",
};

export default function Transactions() {
  const [categories, setCategories] = useState([]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [formState, setFormState] = useState(null); // null | { initial?: tx }
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null); // tx being deleted
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Load categories once
  useEffect(() => {
    api
      .get("/api/categories")
      .then((res) => setCategories(res.data))
      .catch((err) => toast.error(getErrorMessage(err, "Could not load categories")));
  }, []);

  // Wait 400ms after typing stops before searching
  useEffect(() => {
    const id = setTimeout(() => {
      setFilters((f) => (f.search === searchInput.trim() ? f : { ...f, search: searchInput.trim() }));
      setPage(1);
    }, 400);
    return () => clearTimeout(id);
  }, [searchInput]);

  // Load transactions whenever filters, page or reloadKey change
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const params = { page, page_size: PAGE_SIZE };
    Object.entries(filters).forEach(([key, value]) => {
      if (value) params[key] = value;
    });

    api
      .get("/api/transactions", { params })
      .then((res) => {
        if (!cancelled) setResult(res.data);
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err, "Could not load transactions"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [filters, page, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const setFilter = (key, value) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  const changeType = (value) => {
    // A category only fits one type, so clear it when the type changes
    setFilters((f) => ({ ...f, type: value, category_id: "" }));
    setPage(1);
  };

  const clearFilters = () => {
    setFilters(EMPTY_FILTERS);
    setSearchInput("");
    setPage(1);
  };

  const hasFilters = Object.values(filters).some(Boolean);
  const filterCategories = filters.type
    ? categories.filter((c) => c.type === filters.type)
    : categories;

  const handleSave = async (payload) => {
    setSaving(true);
    try {
      if (formState.initial) {
        await api.put(`/api/transactions/${formState.initial.id}`, payload);
        toast.success("Transaction updated");
      } else {
        await api.post("/api/transactions", payload);
        toast.success("Transaction added");
      }
      setFormState(null);
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save the transaction"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleteBusy(true);
    try {
      await api.delete(`/api/transactions/${deleting.id}`);
      toast.success("Transaction deleted");
      setDeleting(null);
      // If that was the last row on this page, step back one page
      if (result.items.length === 1 && page > 1) setPage(page - 1);
      else reload();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not delete the transaction"));
    } finally {
      setDeleteBusy(false);
    }
  };

  const totalPages = result ? Math.max(1, Math.ceil(result.total / PAGE_SIZE)) : 1;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Transactions</h1>
          <p className="mt-1 text-sm text-slate-500">
            Add, edit, search and filter your income and expenses.
          </p>
        </div>
        <button
          onClick={() => setFormState({})}
          className="flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
        >
          <Plus className="h-4 w-4" />
          Add transaction
        </button>
      </div>

      {/* Filters */}
      <div className="mt-6 rounded-2xl bg-white p-4 shadow-card">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search description or category"
              className={`${inputClass} w-full pl-9`}
            />
          </div>
          <select
            value={filters.type}
            onChange={(e) => changeType(e.target.value)}
            className={inputClass}
            aria-label="Filter by type"
          >
            <option value="">All types</option>
            <option value="expense">Expenses</option>
            <option value="income">Income</option>
          </select>
          <select
            value={filters.category_id}
            onChange={(e) => setFilter("category_id", e.target.value)}
            className={inputClass}
            aria-label="Filter by category"
          >
            <option value="">All categories</option>
            {filterCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button
            onClick={clearFilters}
            disabled={!hasFilters && !searchInput}
            className="flex items-center justify-center gap-1 rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-40"
          >
            <X className="h-4 w-4" />
            Clear
          </button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:max-w-md">
          <label className="text-xs font-medium text-slate-500">
            From
            <input
              type="date"
              value={filters.start_date}
              onChange={(e) => setFilter("start_date", e.target.value)}
              className={`${inputClass} mt-1 w-full`}
            />
          </label>
          <label className="text-xs font-medium text-slate-500">
            To
            <input
              type="date"
              value={filters.end_date}
              onChange={(e) => setFilter("end_date", e.target.value)}
              className={`${inputClass} mt-1 w-full`}
            />
          </label>
        </div>
      </div>

      {/* Totals for the current filter */}
      {result && !error && (
        <div className="mt-4 grid grid-cols-3 gap-3">
          <div className="rounded-2xl bg-white p-4 shadow-card">
            <p className="text-xs text-slate-500">Matching</p>
            <p className="mt-1 text-lg font-semibold">{result.total}</p>
          </div>
          <div className="rounded-2xl bg-white p-4 shadow-card">
            <p className="text-xs text-slate-500">Income</p>
            <p className="mt-1 truncate text-lg font-semibold text-emerald-600">
              {money(result.total_income)}
            </p>
          </div>
          <div className="rounded-2xl bg-white p-4 shadow-card">
            <p className="text-xs text-slate-500">Expenses</p>
            <p className="mt-1 truncate text-lg font-semibold text-red-600">
              {money(result.total_expense)}
            </p>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="mt-4 overflow-hidden rounded-2xl bg-white shadow-card">
        {loading && (
          <div className="space-y-3 p-4">
            {[...Array(6)].map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="flex flex-col items-center p-10 text-center">
            <AlertCircle className="h-8 w-8 text-red-500" />
            <p className="mt-3 font-medium">Could not load transactions</p>
            <p className="mt-1 text-sm text-slate-500">{error}</p>
            <button
              onClick={reload}
              className="mt-4 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && result && result.items.length === 0 && (
          <div className="p-10 text-center">
            <p className="font-medium">
              {hasFilters ? "No transactions match your filters" : "No transactions yet"}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {hasFilters
                ? "Try clearing some filters."
                : "Add your first transaction to get started."}
            </p>
          </div>
        )}

        {!loading && !error && result && result.items.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Description</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 text-right font-medium">Amount</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {result.items.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {formatDate(tx.transaction_date)}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3">
                      {tx.description || <span className="text-slate-400">No description</span>}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                        {tx.category_name}
                      </span>
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 text-right font-semibold ${
                        tx.type === "income" ? "text-emerald-600" : "text-red-600"
                      }`}
                    >
                      {tx.type === "income" ? "+" : "-"}
                      {money(tx.amount)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        onClick={() => setFormState({ initial: tx })}
                        aria-label="Edit transaction"
                        className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setDeleting(tx)}
                        aria-label="Delete transaction"
                        className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {result && !error && result.total > PAGE_SIZE && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <p className="text-slate-500">
            Page {page} of {totalPages}
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 font-medium hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 font-medium hover:bg-slate-50 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Add / edit modal */}
      {formState && (
        <Modal
          title={formState.initial ? "Edit transaction" : "Add transaction"}
          onClose={() => !saving && setFormState(null)}
        >
          <TransactionForm
            categories={categories}
            initial={formState.initial}
            saving={saving}
            onSubmit={handleSave}
            onCancel={() => setFormState(null)}
          />
        </Modal>
      )}

      {/* Delete confirmation */}
      {deleting && (
        <ConfirmDialog
          title="Delete transaction?"
          message={`This will permanently delete "${
            deleting.description || deleting.category_name
          }" (${money(deleting.amount)}). This cannot be undone.`}
          loading={deleteBusy}
          onConfirm={handleDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}