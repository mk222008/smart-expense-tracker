import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowDownCircle,
  ArrowUpCircle,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  PiggyBank,
  Percent,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import api, { getErrorMessage } from "../api/client";
import StatCard from "../components/StatCard";
import Skeleton from "../components/Skeleton";
import {
  formatDate,
  money,
  moneyCompact,
  monthLabel,
  shiftMonth,
  shortMonth,
} from "../utils/format";

const PIE_COLORS = [
  "#6366f1", "#10b981", "#f59e0b", "#ef4444", "#06b6d4",
  "#8b5cf6", "#ec4899", "#84cc16", "#f97316", "#14b8a6",
];

function Card({ title, children, className = "" }) {
  return (
    <div className={`rounded-2xl bg-white p-5 shadow-card ${className}`}>
      <h2 className="mb-4 text-base font-semibold">{title}</h2>
      {children}
    </div>
  );
}

function Empty({ text }) {
  return (
    <div className="flex h-48 items-center justify-center text-center text-sm text-slate-400">
      {text}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {[...Array(5)].map((_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}

export default function Dashboard() {
  const now = new Date();
  const [period, setPeriod] = useState({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
  });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const { year, month } = period;
    const params = { year, month };

    Promise.all([
      api.get("/api/analytics/summary", { params }),
      api.get("/api/analytics/monthly-trend", { params: { ...params, months: 6 } }),
      api.get("/api/analytics/category-breakdown", { params }),
      api.get("/api/analytics/insights", { params }),
      api.get("/api/transactions", { params: { page: 1, page_size: 5 } }),
    ])
      .then(([summary, trend, breakdown, insights, recent]) => {
        if (cancelled) return;
        setData({
          summary: summary.data,
          trend: trend.data.map((row) => ({
            label: shortMonth(row.label),
            income: Number(row.income),
            expense: Number(row.expense),
            savings: Number(row.savings),
          })),
          categories: breakdown.data.categories.map((c) => ({
            name: c.category,
            value: Number(c.amount),
            percent: c.percent,
          })),
          insights: insights.data,
          recent: recent.data.items,
        });
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err, "Could not load the dashboard"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [period, reloadKey]);

  const goMonth = (delta) =>
    setPeriod((p) => shiftMonth(p.year, p.month, delta));

  const s = data?.summary;
  const trendHasData = data?.trend.some((r) => r.income > 0 || r.expense > 0);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">
            Your income, expenses and savings at a glance.
          </p>
        </div>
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
      </div>

      <div className="mt-6">
        {loading && <DashboardSkeleton />}

        {!loading && error && (
          <div className="flex flex-col items-center rounded-2xl bg-white p-10 text-center shadow-card">
            <AlertCircle className="h-8 w-8 text-red-500" />
            <p className="mt-3 font-medium">Could not load your dashboard</p>
            <p className="mt-1 text-sm text-slate-500">{error}</p>
            <button
              onClick={() => setReloadKey((k) => k + 1)}
              className="mt-4 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && data && (
          <div className="space-y-6">
            {/* Summary cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <StatCard
                title="Total income"
                value={money(s.total_income)}
                icon={ArrowUpCircle}
                tone="green"
                hint="This month"
              />
              <StatCard
                title="Total expenses"
                value={money(s.total_expense)}
                icon={ArrowDownCircle}
                tone="red"
                hint="This month"
              />
              <StatCard
                title="Remaining balance"
                value={money(s.remaining_balance)}
                icon={Wallet}
                tone="blue"
                hint="All time"
              />
              <StatCard
                title="Monthly savings"
                value={money(s.monthly_savings)}
                icon={PiggyBank}
                tone={Number(s.monthly_savings) < 0 ? "red" : "green"}
                hint="Income minus expenses"
              />
              <StatCard
                title="Savings rate"
                value={`${Number(s.savings_rate).toFixed(1)}%`}
                icon={Percent}
                tone="amber"
                hint="Share of income saved"
              />
            </div>

            {/* Charts row 1 */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card title="Monthly spending trend">
                {trendHasData ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <LineChart data={data.trend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                      <YAxis tickFormatter={moneyCompact} tick={{ fontSize: 12 }} width={50} />
                      <Tooltip formatter={(v) => money(v)} />
                      <Line
                        type="monotone"
                        dataKey="expense"
                        name="Expenses"
                        stroke="#ef4444"
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <Empty text="No transactions in the last 6 months." />
                )}
              </Card>

              <Card title="Income vs expenses">
                {trendHasData ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={data.trend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                      <YAxis tickFormatter={moneyCompact} tick={{ fontSize: 12 }} width={50} />
                      <Tooltip formatter={(v) => money(v)} />
                      <Legend />
                      <Bar dataKey="income" name="Income" fill="#10b981" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="expense" name="Expenses" fill="#ef4444" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <Empty text="No transactions in the last 6 months." />
                )}
              </Card>
            </div>

            {/* Charts row 2 */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card title="Spending by category">
                {data.categories.length > 0 ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <PieChart>
                      <Pie
                        data={data.categories}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={55}
                        outerRadius={95}
                        paddingAngle={2}
                      >
                        {data.categories.map((_, i) => (
                          <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v) => money(v)} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <Empty text="No expenses this month." />
                )}
              </Card>

              <Card title="Insights">
                {data.insights.insights.length > 0 ? (
                  <ul className="space-y-3">
                    {data.insights.insights.map((item, i) => (
                      <li key={i} className="flex gap-3 text-sm">
                        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                        <span>{item.message}</span>
                      </li>
                    ))}
                    {data.insights.suggestions.map((text, i) => (
                      <li
                        key={`s${i}`}
                        className="rounded-xl bg-brand-50 p-3 text-sm text-brand-700"
                      >
                        {text}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty text="Add some transactions to see insights." />
                )}
              </Card>
            </div>

            {/* Recent transactions */}
            <Card title="Recent transactions">
              {data.recent.length > 0 ? (
                <>
                  <ul className="divide-y divide-slate-100">
                    {data.recent.map((tx) => (
                      <li key={tx.id} className="flex items-center justify-between py-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {tx.description || tx.category_name}
                          </p>
                          <p className="text-xs text-slate-500">
                            {tx.category_name} · {formatDate(tx.transaction_date)}
                          </p>
                        </div>
                        <p
                          className={`ml-4 shrink-0 text-sm font-semibold ${
                            tx.type === "income" ? "text-emerald-600" : "text-red-600"
                          }`}
                        >
                          {tx.type === "income" ? "+" : "-"}
                          {money(tx.amount)}
                        </p>
                      </li>
                    ))}
                  </ul>
                  <Link
                    to="/transactions"
                    className="mt-3 inline-block text-sm font-medium text-brand-600 hover:underline"
                  >
                    View all transactions
                  </Link>
                </>
              ) : (
                <Empty text="No transactions yet." />
              )}
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}