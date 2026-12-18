import { useCallback, useEffect, useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import api, { getErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { Card, ErrorBox } from "../components/Card";
import Modal from "../components/Modal";
import ConfirmDialog from "../components/ConfirmDialog";
import Skeleton from "../components/Skeleton";
import { formatDate } from "../utils/format";

const inputClass =
  "w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100";

function CategoryForm({ initial, saving, onSubmit, onCancel }) {
  const isEdit = Boolean(initial);
  const [type, setType] = useState(initial?.type ?? "expense");
  const [name, setName] = useState(initial?.name ?? "");
  const [error, setError] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return setError("Please enter a name");
    setError("");
    onSubmit({ name: clean, type });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {!isEdit && (
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          {["expense", "income"].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setType(t)}
              className={`rounded-lg py-2 text-sm font-medium capitalize transition ${
                type === t ? "bg-white shadow-sm" : "text-slate-500"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      <div>
        <label className="mb-1 block text-sm font-medium" htmlFor="cat-name">
          Name
        </label>
        <input
          id="cat-name"
          type="text"
          maxLength={80}
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={inputClass}
          placeholder="e.g. Pets"
        />
        {isEdit && (
          <p className="mt-1 text-xs text-slate-400">
            The type ({initial.type}) cannot be changed.
          </p>
        )}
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
          {isEdit ? "Save changes" : "Add category"}
        </button>
      </div>
    </form>
  );
}

function CategoryList({ title, items, onEdit, onDelete }) {
  return (
    <Card title={`${title} (${items.length})`}>
      {items.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">No categories yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((c) => (
            <li key={c.id} className="flex items-center justify-between py-2">
              <span className="truncate text-sm">{c.name}</span>
              <div className="flex shrink-0">
                <button
                  onClick={() => onEdit(c)}
                  aria-label={`Rename ${c.name}`}
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  onClick={() => onDelete(c)}
                  aria-label={`Delete ${c.name}`}
                  className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default function Settings() {
  const { user } = useAuth();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [formState, setFormState] = useState(null); // null | { initial? }
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .get("/api/categories")
      .then((res) => {
        if (!cancelled) setCategories(res.data);
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err, "Could not load categories"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const handleSave = async (values) => {
    setSaving(true);
    try {
      if (formState.initial) {
        await api.put(`/api/categories/${formState.initial.id}`, { name: values.name });
        toast.success("Category renamed");
      } else {
        await api.post("/api/categories", values);
        toast.success("Category added");
      }
      setFormState(null);
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save the category"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleteBusy(true);
    try {
      await api.delete(`/api/categories/${deleting.id}`);
      toast.success("Category deleted");
      setDeleting(null);
      reload();
    } catch (err) {
      // e.g. "Cannot delete: 3 transaction(s) use this category"
      toast.error(getErrorMessage(err, "Could not delete the category"));
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const expense = categories.filter((c) => c.type === "expense");
  const income = categories.filter((c) => c.type === "income");

  return (
    <div>
      <h1 className="text-2xl font-semibold">Settings</h1>
      <p className="mt-1 text-sm text-slate-500">Manage your profile and categories.</p>

      <Card title="Profile" className="mt-6">
        <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-slate-500">Name</dt>
            <dd className="mt-1 font-medium">{user?.full_name}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Email</dt>
            <dd className="mt-1 truncate font-medium">{user?.email}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Member since</dt>
            <dd className="mt-1 font-medium">
              {user?.created_at ? formatDate(user.created_at.slice(0, 10)) : "N/A"}
            </dd>
          </div>
        </dl>
      </Card>

      <div className="mt-8 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Categories</h2>
        <button
          onClick={() => setFormState({})}
          className="flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
        >
          <Plus className="h-4 w-4" />
          Add category
        </button>
      </div>

      <div className="mt-4">
        {loading && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Skeleton className="h-72" />
            <Skeleton className="h-72" />
          </div>
        )}

        {!loading && error && (
          <ErrorBox title="Could not load categories" message={error} onRetry={reload} />
        )}

        {!loading && !error && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <CategoryList
              title="Expense categories"
              items={expense}
              onEdit={(c) => setFormState({ initial: c })}
              onDelete={setDeleting}
            />
            <CategoryList
              title="Income categories"
              items={income}
              onEdit={(c) => setFormState({ initial: c })}
              onDelete={setDeleting}
            />
          </div>
        )}
      </div>

      {formState && (
        <Modal
          title={formState.initial ? "Rename category" : "Add category"}
          onClose={() => !saving && setFormState(null)}
        >
          <CategoryForm
            initial={formState.initial}
            saving={saving}
            onSubmit={handleSave}
            onCancel={() => setFormState(null)}
          />
        </Modal>
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete category?"
          message={`Delete "${deleting.name}"? Its budgets are removed too. A category that has transactions cannot be deleted.`}
          loading={deleteBusy}
          onConfirm={handleDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}