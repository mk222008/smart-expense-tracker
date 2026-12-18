from tests.conftest import auth, register
from tests.test_transactions import make_tx


def set_budget(client, headers, amount, category_id=None, year=2026, month=12):
    body = {"year": year, "month": month, "amount": amount}
    if category_id is not None:
        body["category_id"] = category_id
    return client.put("/api/budgets", json=body, headers=headers)


# ---------- Budgets ----------
def test_budget_ok_warning_exceeded(client, headers, categories):
    food = categories[("expense", "Food & Dining")]
    make_tx(client, headers, categories, amount=500)

    assert set_budget(client, headers, 10000, food).json()["status"] == "ok"
    warn = set_budget(client, headers, 600, food).json()
    assert warn["status"] == "warning" and warn["percent_used"] == 83.3
    over = set_budget(client, headers, 400, food).json()
    assert over["status"] == "exceeded" and float(over["remaining"]) == -100


def test_budget_update_does_not_duplicate(client, headers, categories):
    food = categories[("expense", "Food & Dining")]
    set_budget(client, headers, 600, food)
    set_budget(client, headers, 1000, food)
    summary = client.get("/api/budgets", params={"year": 2026, "month": 12}, headers=headers).json()
    assert len(summary["budgets"]) == 1
    assert float(summary["budgets"][0]["budget_amount"]) == 1000


def test_overall_budget_and_alerts(client, headers, categories):
    make_tx(client, headers, categories, amount=900)
    set_budget(client, headers, 1000)  # overall, 90%
    summary = client.get("/api/budgets", params={"year": 2026, "month": 12}, headers=headers).json()
    assert summary["budgets"][0]["category_name"] == "Overall"
    assert len(summary["alerts"]) == 1
    assert summary["alerts"][0]["status"] == "warning"


def test_budget_validation(client, headers, categories):
    salary = categories[("income", "Salary")]
    assert set_budget(client, headers, -5).status_code == 422
    assert set_budget(client, headers, 100, month=13).status_code == 422
    assert set_budget(client, headers, 100, salary).status_code == 400
    assert set_budget(client, headers, 100, 99999).status_code == 404


def test_budget_only_counts_its_own_month(client, headers, categories):
    food = categories[("expense", "Food & Dining")]
    make_tx(client, headers, categories, amount=500, transaction_date="2026-11-10")
    result = set_budget(client, headers, 1000, food, month=12).json()
    assert float(result["spent"]) == 0


def test_budgets_are_private_per_user(client, headers, categories):
    food = categories[("expense", "Food & Dining")]
    budget_id = set_budget(client, headers, 600, food).json()["id"]
    other = auth(register(client, email="mallory@example.com", name="Mallory"))
    assert client.delete(f"/api/budgets/{budget_id}", headers=other).status_code == 404
    summary = client.get("/api/budgets", params={"year": 2026, "month": 12}, headers=other).json()
    assert summary["budgets"] == []


# ---------- Analytics ----------
def seed(client, headers, categories):
    make_tx(client, headers, categories, amount=500, transaction_date="2026-12-10")
    make_tx(
        client, headers, categories,
        category_id=categories[("expense", "Transport")],
        amount=150, transaction_date="2026-12-14",
    )
    make_tx(
        client, headers, categories, amount=300, transaction_date="2026-11-10"
    )
    make_tx(
        client, headers, categories,
        category_id=categories[("income", "Salary")],
        type="income", amount=50000, transaction_date="2026-12-01",
    )


def test_summary_numbers(client, headers, categories):
    seed(client, headers, categories)
    s = client.get("/api/analytics/summary", params={"year": 2026, "month": 12}, headers=headers).json()
    assert float(s["total_income"]) == 50000
    assert float(s["total_expense"]) == 650
    assert float(s["monthly_savings"]) == 49350
    assert s["savings_rate"] == 98.7
    assert float(s["remaining_balance"]) == 50000 - 950


def test_category_breakdown_percentages(client, headers, categories):
    seed(client, headers, categories)
    b = client.get(
        "/api/analytics/category-breakdown", params={"year": 2026, "month": 12}, headers=headers
    ).json()
    assert b["categories"][0]["category"] == "Food & Dining"
    assert abs(sum(c["percent"] for c in b["categories"]) - 100) < 0.2


def test_monthly_trend_has_no_gaps(client, headers, categories):
    seed(client, headers, categories)
    trend = client.get(
        "/api/analytics/monthly-trend", params={"months": 3, "year": 2026, "month": 12}, headers=headers
    ).json()
    assert [r["label"] for r in trend] == ["2026-10", "2026-11", "2026-12"]
    assert float(trend[0]["expense"]) == 0
    assert float(trend[1]["expense"]) == 300


def test_insights_month_over_month(client, headers, categories):
    seed(client, headers, categories)
    i = client.get("/api/analytics/insights", params={"year": 2026, "month": 12}, headers=headers).json()
    assert i["top_category"]["category"] == "Food & Dining"
    assert i["month_over_month"]["change_percent"] > 0


def test_insights_with_no_data(client, headers):
    i = client.get("/api/analytics/insights", params={"year": 2026, "month": 12}, headers=headers).json()
    assert i["top_category"] is None
    assert len(i["insights"]) == 1


def test_analytics_are_private_per_user(client, headers, categories):
    seed(client, headers, categories)
    other = auth(register(client, email="mallory@example.com", name="Mallory"))
    s = client.get("/api/analytics/summary", params={"year": 2026, "month": 12}, headers=other).json()
    assert float(s["total_income"]) == 0 and float(s["total_expense"]) == 0


# ---------- Predictions and reports ----------
def test_prediction_needs_enough_history(client, headers, categories):
    make_tx(client, headers, categories, transaction_date="2026-10-10")
    res = client.get("/api/predictions/expenses", headers=headers).json()
    assert res["status"] == "insufficient_data"
    assert res["next_month"] is None
    assert res["is_estimate"] is True


def test_prediction_with_history(client, headers, categories):
    for month, amount in [("2025-01", 1000), ("2025-02", 1100), ("2025-03", 1200), ("2025-04", 1300)]:
        make_tx(client, headers, categories, amount=amount, transaction_date=f"{month}-15")
    res = client.get("/api/predictions/expenses", headers=headers).json()
    assert res["status"] == "ok"
    assert res["next_month"]["predicted"] > 0
    assert res["next_month"]["trend"] == "rising"


def test_csv_export_and_formula_protection(client, headers, categories):
    make_tx(client, headers, categories, description="=SUM(A1:A9)")
    res = client.get("/api/reports/transactions.csv", headers=headers)
    assert res.status_code == 200
    text = res.content.decode("utf-8-sig")
    assert text.startswith("Date,Type,Category,Amount,Description")
    assert "'=SUM(A1:A9)" in text


def test_pdf_report_is_valid_even_for_empty_month(client, headers):
    res = client.get("/api/reports/monthly.pdf", params={"year": 2026, "month": 3}, headers=headers)
    assert res.status_code == 200
    assert res.content.startswith(b"%PDF")