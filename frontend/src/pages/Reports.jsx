import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Download, FileText, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import api, { getErrorMessage } from "../api/client";
import { downloadFile } from "../utils/download";
import { Card, Empty, ErrorBox } from "../components/Card";
import Skeleton from "../components/Skeleton";
import { money, monthLabel, shiftMonth } from "../utils/format";

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100";

const EMPTY_CSV = { start_date: "", end_date: "", type: "", category_id: "" };

function DownloadButton({ busy, onClick, children }) {
  return (
    <button
      onClick={onClick}
      disabled={busy}
      className="flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
      {children}
    </button>
  );
}

export default function Reports() {
  const now = new Date();
  const [categories, setCategories] = useState([]);

  // CSV export
  const [csv, setCsv] = useState(EMPTY_CSV);
  const [csvBusy, setCsvBusy] = useState(false);

  // PDF export
  const [period, setPeriod] = useState({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
  });
  const [pdfBusy, setPdfBusy] = useState(false);

  // Category report
  const [range, setRange] = useState({ start_date: "", end_date: "" });
  const [reportType, setReportType] = useState("expense");
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    api
      .get("/api/categories")
      .then((res) => setCategories(res.data))
      .catch((err) => toast.error(getErrorMessage(err, "Could not load categories")));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const params = { type: reportType };
    if (range.start_date) params.start_date = range.start_date;
    if (range.end_date) params.end_date = range.end_date;

    api
      .get("/api/reports/category-report", { params })
      .then((res) => {
        if (!cancelled) setReport(res.data);
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err, "Could not load the report"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [range, reportType, reloadKey]);

  const csvCategories = csv.type ? categories.filter((c) => c.type === csv.type) : categories;

  const setCsvField = (key, value) =>
    setCsv((c) => ({ ...c, [key]: value, ...(key === "type" ? { category_id: "" } : {}) }));

  const handleCsv = async () => {
    if (csv.start_date && csv.end_date && csv.start_date > csv.end_date) {
      toast.error("The start date must be before the end date");
      return;
    }
    const params = {};
    Object.entries(csv).forEach(([k, v]) => {
      if (v) params[k] = v;
    });
    setCsvBusy(true);
    try {
      await downloadFile("/api/reports/transactions.csv", params, "transactions.csv");
      toast.success("CSV downloaded");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not download the CSV"));
    } finally {
      setCsvBusy(false);
    }
  };

  const handlePdf = async () => {
    const { year, month } = period;
    setPdfBusy(true);
    try {
      await downloadFile(
        "/api/reports/monthly.pdf",
        { year, month },
        `report-${year}-${String(month).padStart(2, "0")}.pdf`
      );
      toast.success("PDF downloaded");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not download the PDF"));
    } finally {
      setPdfBusy(false);
    }
  };

  const goMonth = (delta) => setPeriod((p) => shiftMonth(p.year, p.month, delta));

  return (
    <div>
      <h1 className="text-2xl font-semibold">Reports</h1>
      <p className="mt-1 text-sm text-slate-500">
        Download CSV and PDF reports of your finances.
      </p>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Export transactions (CSV)">
          <p className="mb-4 text-sm text-slate-500">
            Leave everything empty to export all transactions. Opens in Excel or Google Sheets.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-medium text-slate-500">
              From
              <input
                type="date"
                value={csv.start_date}
                onChange={(e) => setCsvField("start_date", e.target.value)}
                className={`${inputClass} mt-1`}
              />
            </label>
            <label className="text-xs font-medium text-slate-500">
              To
              <input
                type="date"
                value={csv.end_date}
                onChange={(e) => setCsvField("end_date", e.target.value)}
                className={`${inputClass} mt-1`}
              />
            </label>
            <select
              value={csv.type}
              onChange={(e) => setCsvField("type", e.target.value)}
              className={inputClass}
              aria-label="Type"
            >
              <option value="">All types</option>
              <option value="expense">Expenses</option>
              <option value="income">Income</option>
            </select>
            <select
              value={csv.category_id}
              onChange={(e) => setCsvField("category_id", e.target.value)}
              className={inputClass}
              aria-label="Category"
            >
              <option value="">All categories</option>
              {csvCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <DownloadButton busy={csvBusy} onClick={handleCsv}>
              Download CSV
            </DownloadButton>
            <button
              onClick={() => setCsv(EMPTY_CSV)}
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium hover:bg-slate-50"
            >
              Reset filters
            </button>
          </div>
        </Card>

        <Card title="Monthly report (PDF)">
          <p className="mb-4 text-sm text-slate-500">
            A one-month summary with category breakdown, budgets and every transaction.
          </p>
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 p-1 sm:w-fit">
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
          <div className="mt-4 flex items-center gap-3">
            <DownloadButton busy={pdfBusy} onClick={handlePdf}>
              Download PDF
            </DownloadButton>
            <FileText className="h-5 w-5 text-slate-300" />
          </div>
        </Card>
      </div>

      <Card
        className="mt-6"
        title="Category report"
        action={
          <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
            {["expense", "income"].map((t) => (
              <button
                key={t}
                onClick={() => setReportType(t)}
                className={`rounded-lg px-3 py-1 text-sm font-medium capitalize ${
                  reportType === t ? "bg-white shadow-sm" : "text-slate-500"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        }
      >
        <div className="mb-4 grid grid-cols-2 gap-3 sm:max-w-md">
          <label className="text-xs font-medium text-slate-500">
            From
            <input
              type="date"
              value={range.start_date}
              onChange={(e) => setRange((r) => ({ ...r, start_date: e.target.value }))}
              className={`${inputClass} mt-1`}
            />
          </label>
          <label className="text-xs font-medium text-slate-500">
            To
            <input
              type="date"
              value={range.end_date}
              onChange={(e) => setRange((r) => ({ ...r, end_date: e.target.value }))}
              className={`${inputClass} mt-1`}
            />
          </label>
        </div>

        {loading && <Skeleton className="h-48" />}

        {!loading && error && (
          <ErrorBox
            title="Could not load the report"
            message={error}
            onRetry={() => setReloadKey((k) => k + 1)}
          />
        )}

        {!loading && !error && report && report.categories.length === 0 && (
          <Empty text={`No ${reportType} transactions in this range.`} />
        )}

        {!loading && !error && report && report.categories.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2 font-medium">Category</th>
                  <th className="py-2 text-right font-medium">Transactions</th>
                  <th className="py-2 text-right font-medium">Total</th>
                  <th className="py-2 text-right font-medium">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.categories.map((c) => (
                  <tr key={c.category}>
                    <td className="py-2.5">{c.category}</td>
                    <td className="py-2.5 text-right text-slate-500">{c.count}</td>
                    <td className="py-2.5 text-right">{money(c.total)}</td>
                    <td className="py-2.5 text-right text-slate-500">
                      {Number(c.percent).toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-slate-200 font-semibold">
                <tr>
                  <td className="py-2.5">Total</td>
                  <td />
                  <td className="py-2.5 text-right">{money(report.total)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}