from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import Category, Transaction, User

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])

ZERO = Decimal("0")


def _month_range(year: int, month: int) -> tuple[date, date]:
    start = date(year, month, 1)
    end = date(year + 1, 1, 1) if month == 12 else date(year, month + 1, 1)
    return start, end


def _shift_month(year: int, month: int, delta: int) -> tuple[int, int]:
    index = year * 12 + (month - 1) + delta
    return index // 12, index % 12 + 1


def _totals(db: Session, user_id: int, start: date, end: date) -> tuple[Decimal, Decimal]:
    rows = db.execute(
        select(Transaction.type, func.coalesce(func.sum(Transaction.amount), 0))
        .where(
            Transaction.user_id == user_id,
            Transaction.transaction_date >= start,
            Transaction.transaction_date < end,
        )
        .group_by(Transaction.type)
    ).all()
    data = {r[0]: r[1] for r in rows}
    return data.get("income", ZERO), data.get("expense", ZERO)


def _expenses_by_category(
    db: Session, user_id: int, start: date, end: date
) -> list[tuple[str, Decimal]]:
    rows = db.execute(
        select(Category.name, func.sum(Transaction.amount))
        .join(Category, Category.id == Transaction.category_id)
        .where(
            Transaction.user_id == user_id,
            Transaction.type == "expense",
            Transaction.transaction_date >= start,
            Transaction.transaction_date < end,
        )
        .group_by(Category.name)
        .order_by(func.sum(Transaction.amount).desc())
    ).all()
    return [(r[0], r[1]) for r in rows]


def _rate(income: Decimal, expense: Decimal) -> float:
    if income <= 0:
        return 0.0
    return round(float((income - expense) / income * 100), 1)


@router.get("/summary")
def summary(
    year: int = Query(ge=2000, le=2100),
    month: int = Query(ge=1, le=12),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Totals for one month plus all-time balance."""
    start, end = _month_range(year, month)
    income, expense = _totals(db, current_user.id, start, end)

    all_income, all_expense = _totals(
        db, current_user.id, date(1900, 1, 1), date(2200, 1, 1)
    )
    return {
        "year": year,
        "month": month,
        "total_income": income,
        "total_expense": expense,
        "monthly_savings": income - expense,
        "savings_rate": _rate(income, expense),
        "remaining_balance": all_income - all_expense,
    }


@router.get("/monthly-trend")
def monthly_trend(
    months: int = Query(default=6, ge=1, le=24),
    year: int | None = None,
    month: int | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Income, expenses and savings for the last N months, oldest first."""
    today = date.today()
    end_year, end_month = (year or today.year), (month or today.month)

    result = []
    for offset in range(-(months - 1), 1):
        y, m = _shift_month(end_year, end_month, offset)
        start, end = _month_range(y, m)
        income, expense = _totals(db, current_user.id, start, end)
        result.append(
            {
                "year": y,
                "month": m,
                "label": f"{y}-{m:02d}",
                "income": income,
                "expense": expense,
                "savings": income - expense,
            }
        )
    return result


@router.get("/category-breakdown")
def category_breakdown(
    year: int = Query(ge=2000, le=2100),
    month: int = Query(ge=1, le=12),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Expense per category for one month, with percentage of the total."""
    start, end = _month_range(year, month)
    rows = _expenses_by_category(db, current_user.id, start, end)
    total = sum((amount for _, amount in rows), ZERO)
    return {
        "year": year,
        "month": month,
        "total_expense": total,
        "categories": [
            {
                "category": name,
                "amount": amount,
                "percent": round(float(amount / total * 100), 1) if total else 0.0,
            }
            for name, amount in rows
        ],
    }


@router.get("/insights")
def insights(
    year: int = Query(ge=2000, le=2100),
    month: int = Query(ge=1, le=12),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Rule-based financial insights for one month."""
    start, end = _month_range(year, month)
    prev_year, prev_month = _shift_month(year, month, -1)
    prev_start, prev_end = _month_range(prev_year, prev_month)

    income, expense = _totals(db, current_user.id, start, end)
    _, prev_expense = _totals(db, current_user.id, prev_start, prev_end)
    current_cats = _expenses_by_category(db, current_user.id, start, end)
    prev_cats = dict(_expenses_by_category(db, current_user.id, prev_start, prev_end))

    items: list[dict] = []
    suggestions: list[str] = []

    if not current_cats and income == 0:
        return {
            "year": year,
            "month": month,
            "savings_rate": 0.0,
            "top_category": None,
            "month_over_month": None,
            "unusual_increases": [],
            "insights": [
                {
                    "type": "info",
                    "message": "No transactions this month yet. Add some to see insights.",
                }
            ],
            "suggestions": [],
        }

    # 1. Highest spending category
    top = None
    if current_cats:
        name, amount = current_cats[0]
        share = round(float(amount / expense * 100), 1) if expense else 0.0
        top = {"category": name, "amount": amount, "percent": share}
        items.append(
            {
                "type": "top_category",
                "message": f"Your highest spending category is {name} "
                f"({amount:.2f}, {share:.0f}% of expenses).",
            }
        )
        if share >= 40:
            suggestions.append(
                f"{name} takes {share:.0f}% of your spending. "
                f"Setting a budget for it could help."
            )

    # 2. Month-over-month comparison
    mom = None
    if prev_expense > 0:
        change = round(float((expense - prev_expense) / prev_expense * 100), 1)
        mom = {
            "current": expense,
            "previous": prev_expense,
            "change_percent": change,
        }
        if change > 0:
            items.append(
                {
                    "type": "month_over_month",
                    "message": f"You spent {change:.0f}% more than last month "
                    f"({expense:.2f} vs {prev_expense:.2f}).",
                }
            )
        elif change < 0:
            items.append(
                {
                    "type": "month_over_month",
                    "message": f"You spent {abs(change):.0f}% less than last month "
                    f"({expense:.2f} vs {prev_expense:.2f}). Nice work.",
                }
            )
        else:
            items.append(
                {
                    "type": "month_over_month",
                    "message": "Your spending is the same as last month.",
                }
            )
    else:
        items.append(
            {
                "type": "month_over_month",
                "message": "No spending recorded last month, so there is nothing to compare yet.",
            }
        )

    # 3. Unusual increases (category up 50%+ and at least 100 more)
    unusual = []
    for name, amount in current_cats:
        before = prev_cats.get(name, ZERO)
        if before > 0:
            pct = round(float((amount - before) / before * 100), 1)
            if pct >= 50 and (amount - before) >= 100:
                unusual.append(
                    {
                        "category": name,
                        "current": amount,
                        "previous": before,
                        "increase_percent": pct,
                    }
                )
                items.append(
                    {
                        "type": "unusual_increase",
                        "message": f"{name} spending rose {pct:.0f}% "
                        f"({before:.2f} to {amount:.2f}).",
                    }
                )
                suggestions.append(
                    f"Review your {name} transactions. They jumped noticeably this month."
                )

    # 4. Savings rate
    rate = _rate(income, expense)
    if income > 0:
        items.append(
            {"type": "savings_rate", "message": f"Your savings rate this month is {rate:.0f}%."}
        )
        if rate < 0:
            suggestions.append(
                "You spent more than you earned this month. Look for categories to cut."
            )
        elif rate < 10:
            suggestions.append(
                "Aim to save at least 10 to 20% of your income. Small cuts in your top categories can help."
            )
        elif rate >= 30:
            suggestions.append(
                "Great savings rate. Consider moving part of it into savings or investments."
            )
    else:
        items.append(
            {
                "type": "savings_rate",
                "message": "No income recorded this month, so a savings rate cannot be calculated.",
            }
        )

    return {
        "year": year,
        "month": month,
        "savings_rate": rate,
        "top_category": top,
        "month_over_month": mom,
        "unusual_increases": unusual,
        "insights": items,
        "suggestions": suggestions,
    }