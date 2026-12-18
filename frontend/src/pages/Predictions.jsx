import { useEffect, useState } from "react";
import { Info, Minus, TrendingDown, TrendingUp } from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import api, { getErrorMessage } from "../api/client";
import { Card, Empty, ErrorBox } from "../components/Card";
import StatCard from "../components/StatCard";
import Skeleton from "../components/Skeleton";
import { money, moneyCompact, shortMonth } from "../utils/format";

const TREND = {
  rising: { label: "Rising", icon: TrendingUp, tone: "red" },
  falling: { label: "Falling", icon: TrendingDown, tone: "green" },
  flat: { label: "Flat", icon: Minus, tone: "blue" },
};

export default function Predictions() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    api
      .get("/api/predictions/expenses")
      .then((res) => {
        if (!cancelled) setData(res.data);
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err, "Could not load predictions"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const next = data?.next_month;

  // Chart rows: completed months, the month in progress, then the forecast
  const rows = data
    ? data.history.map((h) => ({
        label: shortMonth(h.label),
        actual: h.in_progress ? null : Number(h.actual),
        partial: h.in_progress ? Number(h.actual) : null,
        predicted: h.predicted === null ? null : Number(h.predicted),
      }))
    : [];
  if (next) {
    rows.push({
      label: shortMonth(next.label),
      actual: null,
      partial: null,
      predicted: Number(next.predicted),
    });
  }

  const trend = next ? TREND[next.trend] ?? TREND.flat : null;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">Expense Predictions</h1>
        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
          Estimate
        </span>
      </div>
      <p className="mt-1 text-sm text-slate-500">
        Machine learning estimates of your future spending.
      </p>

      <div className="mt-6">
        {loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-28" />
              ))}
            </div>
            <Skeleton className="h-80" />
          </div>
        )}

        {!loading && error && (
          <ErrorBox
            title="Could not load predictions"
            message={error}
            onRetry={() => setReloadKey((k) => k + 1)}
          />
        )}

        {!loading && !error && data && (
          <div className="space-y-6">
            <div className="flex gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
              <div>
                <p>{data.confidence_note}</p>
                <p className="mt-1 text-xs text-slate-400">Method: {data.method}</p>
              </div>
            </div>

            {data.status === "insufficient_data" && (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
                <p className="font-medium">Not enough data for a forecast yet</p>
                <p className="mt-1 text-sm text-slate-500">{data.message}</p>
                <p className="mt-1 text-sm text-slate-500">
                  The current month is left out because it is not finished. At least{" "}
                  {data.min_months_required} completed months are needed.
                </p>
              </div>
            )}

            {next && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <StatCard
                  title={`Predicted spending, ${shortMonth(next.label)}`}
                  value={money(next.predicted)}
                  icon={trend.icon}
                  tone="blue"
                  hint="Estimate"
                />
                <StatCard
                  title="Likely range"
                  value={`${moneyCompact(next.range_low)} to ${moneyCompact(next.range_high)}`}
                  icon={Info}
                  tone="amber"
                  hint="Prediction plus or minus typical error"
                />
                <StatCard
                  title="Trend"
                  value={trend.label}
                  icon={trend.icon}
                  tone={trend.tone}
                  hint={`${Number(next.monthly_change) >= 0 ? "+" : "-"}${money(
                    Math.abs(next.monthly_change)
                  )} per month`}
                />
              </div>
            )}

            <Card title="Actual vs predicted spending">
              {rows.length > 0 ? (
                <ResponsiveContainer width="100%" height={320}>
                  <LineChart data={rows}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis tickFormatter={moneyCompact} tick={{ fontSize: 12 }} width={50} />
                    <Tooltip formatter={(v) => (v === null ? "" : money(v))} />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="actual"
                      name="Actual"
                      stroke="#ef4444"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="predicted"
                      name="Predicted"
                      stroke="#6366f1"
                      strokeWidth={2}
                      strokeDasharray="6 4"
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="partial"
                      name="This month so far"
                      stroke="#f59e0b"
                      strokeWidth={0}
                      dot={{ r: 5, fill: "#f59e0b" }}
                      legendType="circle"
                    />
                    {next && (
                      <ReferenceDot
                        x={shortMonth(next.label)}
                        y={Number(next.predicted)}
                        r={7}
                        fill="#6366f1"
                        stroke="#fff"
                        strokeWidth={2}
                      />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <Empty text="No expense data yet. Add transactions to see predictions." />
              )}
              {next && (
                <p className="mt-2 text-xs text-slate-400">
                  The large dot on the right is the forecast for {shortMonth(next.label)}.
                </p>
              )}
            </Card>

            {data.history.length > 0 && (
              <Card title="History">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-100 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="py-2 font-medium">Month</th>
                        <th className="py-2 text-right font-medium">Actual</th>
                        <th className="py-2 text-right font-medium">Predicted</th>
                        <th className="py-2 text-right font-medium">Difference</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.history.map((h) => {
                        const diff =
                          h.predicted === null ? null : Number(h.actual) - Number(h.predicted);
                        return (
                          <tr key={h.label}>
                            <td className="py-2.5">
                              {shortMonth(h.label)}
                              {h.in_progress && (
                                <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">
                                  in progress
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 text-right">{money(h.actual)}</td>
                            <td className="py-2.5 text-right text-slate-500">
                              {h.predicted === null ? "N/A" : money(h.predicted)}
                            </td>
                            <td className="py-2.5 text-right text-slate-500">
                              {diff === null || h.in_progress
                                ? "N/A"
                                : `${diff >= 0 ? "+" : "-"}${money(Math.abs(diff))}`}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}

            {data.status === "ok" && (
              <p className="text-xs text-slate-400">{data.message}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}