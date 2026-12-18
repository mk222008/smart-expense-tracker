from dataclasses import dataclass
from datetime import date

import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression

MIN_MONTHS = 3  # fewer months than this is not enough to fit a trend


@dataclass
class PredictionResult:
    status: str  # "ok" or "insufficient_data"
    history: list[dict]
    next_month: dict | None
    message: str


def _next_month(year: int, month: int) -> tuple[int, int]:
    return (year + 1, 1) if month == 12 else (year, month + 1)


def build_monthly_series(rows: list[tuple[date, float]]) -> pd.DataFrame:
    """Turn (date, amount) rows into one total per calendar month,
    including months with no spending (as 0), so the time axis has no gaps."""
    if not rows:
        return pd.DataFrame(columns=["period", "actual"])

    df = pd.DataFrame(rows, columns=["date", "amount"])
    df["period"] = pd.to_datetime(df["date"]).dt.to_period("M")
    monthly = df.groupby("period")["amount"].sum()

    full_range = pd.period_range(monthly.index.min(), monthly.index.max(), freq="M")
    monthly = monthly.reindex(full_range, fill_value=0.0)
    return monthly.rename_axis("period").reset_index(name="actual")


def predict_expenses(rows: list[tuple[date, float]], current_period: pd.Period) -> PredictionResult:
    """Fit a linear trend to COMPLETED months and forecast the next month.

    The current (still in progress) month is shown in history but excluded
    from training, because a partial month would drag the trend down.
    """
    series = build_monthly_series(rows)
    if series.empty:
        return PredictionResult(
            "insufficient_data", [], None,
            "No expense data yet. Add transactions to see predictions.",
        )

    completed = series[series["period"] < current_period].reset_index(drop=True)

    if len(completed) < MIN_MONTHS:
        history = [
            {"label": str(p), "actual": round(float(a), 2), "predicted": None, "in_progress": p >= current_period}
            for p, a in zip(series["period"], series["actual"])
        ]
        return PredictionResult(
            "insufficient_data", history, None,
            f"At least {MIN_MONTHS} completed months of expenses are needed. "
            f"You have {len(completed)}.",
        )

    x = np.arange(len(completed)).reshape(-1, 1)
    y = completed["actual"].to_numpy(dtype=float)
    model = LinearRegression().fit(x, y)
    fitted = np.clip(model.predict(x), 0, None)

    history = []
    for i, row in completed.iterrows():
        history.append({
            "label": str(row["period"]),
            "actual": round(float(row["actual"]), 2),
            "predicted": round(float(fitted[i]), 2),
            "in_progress": False,
        })

    # Current month: show actual so far, with the model's estimate for it
    current_row = series[series["period"] == current_period]
    forecast_year, forecast_month = current_period.year, current_period.month
    if not current_row.empty:
        cur_x = np.array([[len(completed)]])
        cur_pred = max(float(model.predict(cur_x)[0]), 0.0)
        history.append({
            "label": str(current_period),
            "actual": round(float(current_row["actual"].iloc[0]), 2),
            "predicted": round(cur_pred, 2),
            "in_progress": True,
        })
        forecast_year, forecast_month = _next_month(forecast_year, forecast_month)
        next_index = len(completed) + 1
    else:
        next_index = len(completed)

    # Forecast target: the current month if it has no data yet, otherwise next month
    if current_row.empty:
        target_year, target_month = current_period.year, current_period.month
    else:
        target_year, target_month = forecast_year, forecast_month

    forecast_value = max(float(model.predict(np.array([[next_index]]))[0]), 0.0)

    residual_std = float(np.std(y - fitted))
    slope = float(model.coef_[0])
    trend = "rising" if slope > 1 else "falling" if slope < -1 else "flat"

    return PredictionResult(
        "ok",
        history,
        {
            "label": f"{target_year}-{target_month:02d}",
            "predicted": round(forecast_value, 2),
            "range_low": round(max(forecast_value - residual_std, 0.0), 2),
            "range_high": round(forecast_value + residual_std, 2),
            "trend": trend,
            "monthly_change": round(slope, 2),
        },
        f"Based on {len(completed)} completed months using linear regression.",
    )