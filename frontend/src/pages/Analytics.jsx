import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  Lightbulb,
  Percent,
  Tag,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import api, { getErrorMessage } from "../api/client";
import { Card, Empty, ErrorBox } from "../components/Card";
import StatCard from "../components/StatCard";
import Skeleton from "../components/Skeleton";
import { money, moneyCompact, monthLabel, shiftMonth, shortMonth } from "../utils/format";

const COLORS = [
  "#6366f1", "#10b981", "#f59e0b", "#ef4444", "#06b6d4",
  "#8b5cf6", "#ec4899", "#84cc16", "#f97316", "#14b8a6",
];

export default function Analytics() {
  const now = new Date();
  const [period, setPeriod] = useState({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
  });
  const [months, setMonths] = useState(6);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([
      api.get("/api/analytics/monthly-trend", { params: { ...period, months } }),
      api.get("/api/analytics/category-breakdown", { params: period }),
      api.get("/api/analytics/insights", { params: period }),
    ])
      .then(([trend, breakdown, insights]) => {
        if (cancelled) return;
        setData({
          trend: trend.data.map((r) => ({
            label: shortMonth(r.label),
            income: Number(r.income),
            expense: Number(r.expense),
            savings: Number(r.savings),
          })),
          categories: breakdown.data.categories.map((c) => ({
            name: c.category,
            value: Number(c.amount),
            percent: Number(c.percent),
          })),
          totalExpense: Number(breakdown.data.total_expense),
          insights: insights.data,
        });
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err, "Could not load analytics"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [period, months, reloadKey]);

  const goMonth = (delta) => setPeriod((p) => shiftMonth(p.year, p.month, delta));

  const ins = data?.insights;
  const top = ins?.top_category;
  const mom = ins?.month_over_month;
  const trendHasData = data?.trend.some((r) => r.income > 0 || r.expense > 0);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Analytics</h1>
          <p className="mt-1 text-sm text-slate-500">
            Charts and insights about your spending habits.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-1 rounded-xl bg-white p-1 shadow-card">
            {[6, 12].map((n) => (
              <button
                key={n}
                onClick={() => setMonths(n)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
                  months === n ? "bg-brand-50 text-brand-700" : "text-slate-500 hover:bg-slate-100"
                }`}
              >
                {n} months
              </button>
            ))}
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
      </div>

      <div className="mt-6">
        {loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[...Array(4)].map((_, i) => (
                <Skeleton key={i} className="h-28" />
              ))}
            </div>
            <Skeleton className="h-80" />
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Skeleton className="h-80" />
              <Skeleton className="h-80" />
            </div>
          </div>
        )}

        {!loading && error && (
          <ErrorBox
            title="Could not load analytics"
            message={error}
            onRetry={() => setReloadKey((k) => k + 1)}
          />
        )}

        {!loading && !error && data && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                title="Top category"
                value={top ? top.category : "None yet"}
                icon={Tag}
                tone="blue"
                hint={top ? `${money(top.amount)} · ${Number(top.percent).toFixed(0)}% of expenses` : "No expenses this month"}
              />
              <StatCard
                title="Vs last month"
                value={
                  mom
                    ? `${mom.change_percent > 0 ? "+" : ""}${Number(mom.change_percent).toFixed(1)}%`
                    : "N/A"
                }
                icon={mom && mom.change_percent < 0 ? TrendingDown : TrendingUp}
                tone={mom ? (mom.change_percent > 0 ? "red" : "green") : "blue"}
                hint={mom ? `${money(mom.current)} vs ${money(mom.previous)}` : "No spending last month"}
              />
              <StatCard
                title="Savings rate"
                value={`${Number(ins.savings_rate).toFixed(1)}%`}
                icon={Percent}
                tone={Number(ins.savings_rate) < 0 ? "red" : "green"}
                hint="Share of income saved"
              />
              <StatCard
                title="Unusual increases"
                value={String(ins.unusual_increases.length)}
                icon={Flame}
                tone="amber"
                hint="Categories up 50% or more"
              />
            </div>

            <Card title={`Income, expenses and savings (last ${months} months)`}>
              {trendHasData ? (
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={data.trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis tickFormatter={moneyCompact} tick={{ fontSize: 12 }} width={50} />
                    <Tooltip formatter={(v) => money(v)} />
                    <Legend />
                    <Line type="monotone" dataKey="income" name="Income" stroke="#10b981" strokeWidth={2.5} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="expense" name="Expenses" stroke="#ef4444" strokeWidth={2.5} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="savings" name="Savings" stroke="#6366f1" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <Empty text="No transactions in this period." />
              )}
            </Card>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card title={`Spending by category, ${monthLabel(period.year, period.month)}`}>
                {data.categories.length > 0 ? (
                  <ResponsiveContainer
                    width="100%"
                    height={Math.max(220, data.categories.length * 44)}
                  >
                    <BarChart data={data.categories} layout="vertical" margin={{ left: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                      <XAxis type="number" tickFormatter={moneyCompact} tick={{ fontSize: 12 }} />
                      <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 12 }} />
                      <Tooltip formatter={(v) => money(v)} />
                      <Bar dataKey="value" name="Spent" radius={[0, 4, 4, 0]}>
                        {data.categories.map((_, i) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <Empty text="No expenses this month." />
                )}
              </Card>

              <Card title="Category breakdown">
                {data.categories.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-100 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="py-2 font-medium">Category</th>
                          <th className="py-2 text-right font-medium">Amount</th>
                          <th className="py-2 text-right font-medium">Share</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.categories.map((c, i) => (
                          <tr key={c.name}>
                            <td className="py-2.5">
                              <span
                                className="mr-2 inline-block h-2.5 w-2.5 rounded-full"
                                style={{ background: COLORS[i % COLORS.length] }}
                              />
                              {c.name}
                            </td>
                            <td className="py-2.5 text-right">{money(c.value)}</td>
                            <td className="py-2.5 text-right text-slate-500">{c.percent.toFixed(1)}%</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="border-t border-slate-200 font-semibold">
                        <tr>
                          <td className="py-2.5">Total</td>
                          <td className="py-2.5 text-right">{money(data.totalExpense)}</td>
                          <td />
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                ) : (
                  <Empty text="No expenses this month." />
                )}
              </Card>
            </div>

            <Card title="Insights">
              <ul className="space-y-3">
                {ins.insights.map((item, i) => (
                  <li key={i} className="flex gap-3 text-sm">
                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                    <span>{item.message}</span>
                  </li>
                ))}
              </ul>
              {ins.suggestions.length > 0 && (
                <div className="mt-4 space-y-2">
                  <p className="text-xs font-medium uppercase text-slate-500">Suggestions</p>
                  {ins.suggestions.map((text, i) => (
                    <p key={i} className="rounded-xl bg-brand-50 p-3 text-sm text-brand-700">
                      {text}
                    </p>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}