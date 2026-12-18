from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.deps import get_current_user
from app.models import Budget, Category, Transaction, User
from app.schemas import BudgetAlert, BudgetSet, BudgetStatus, BudgetSummary

router = APIRouter(prefix="/api/budgets", tags=["Budgets"])

WARNING_PERCENT = 80.0


def _month_range(year: int, month: int) -> tuple[date, date]:
    """First day of the month and first day of the next month."""
    start = date(year, month, 1)
    end = date(year + 1, 1, 1) if month == 12 else date(year, month + 1, 1)
    return start, end


def _spent_overall(db: Session, user_id: int, start: date, end: date) -> Decimal:
    return db.scalar(
        select(func.coalesce(func.sum(Transaction.amount), 0)).where(
            Transaction.user_id == user_id,
            Transaction.type == "expense",
            Transaction.transaction_date >= start,
            Transaction.transaction_date < end,
        )
    )


def _spent_by_category(
    db: Session, user_id: int, start: date, end: date
) -> dict[int, Decimal]:
    rows = db.execute(
        select(Transaction.category_id, func.sum(Transaction.amount))
        .where(
            Transaction.user_id == user_id,
            Transaction.type == "expense",
            Transaction.transaction_date >= start,
            Transaction.transaction_date < end,
        )
        .group_by(Transaction.category_id)
    ).all()
    return {row[0]: row[1] for row in rows}


def _build_status(budget: Budget, spent: Decimal) -> BudgetStatus:
    amount = budget.amount
    percent = float(round(spent / amount * 100, 1)) if amount else 0.0
    if percent >= 100:
        state = "exceeded"
    elif percent >= WARNING_PERCENT:
        state = "warning"
    else:
        state = "ok"
    return BudgetStatus(
        id=budget.id,
        category_id=budget.category_id,
        category_name=budget.category.name if budget.category else "Overall",
        year=budget.year,
        month=budget.month,
        budget_amount=amount,
        spent=spent,
        remaining=amount - spent,
        percent_used=percent,
        status=state,
    )


def _alert_for(item: BudgetStatus) -> BudgetAlert | None:
    if item.status == "ok":
        return None
    label = "overall budget" if item.category_name == "Overall" else (
        f"{item.category_name} budget"
    )
    if item.status == "exceeded":
        over = abs(item.remaining)
        message = f"You have exceeded your {label} by {over:.2f}."
    else:
        message = (
            f"You have used {item.percent_used:.0f}% of your {label}. "
            f"{item.remaining:.2f} left."
        )
    return BudgetAlert(
        category_name=item.category_name,
        status=item.status,
        percent_used=item.percent_used,
        message=message,
    )


@router.put("", response_model=BudgetStatus)
def set_budget(
    payload: BudgetSet,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create the budget, or update it if one already exists for that month."""
    if payload.category_id is not None:
        category = db.scalar(
            select(Category).where(
                Category.id == payload.category_id,
                Category.user_id == current_user.id,
            )
        )
        if category is None:
            raise HTTPException(status_code=404, detail="Category not found")
        if category.type != "expense":
            raise HTTPException(
                status_code=400, detail="Budgets can only be set for expense categories"
            )

    query = select(Budget).where(
        Budget.user_id == current_user.id,
        Budget.year == payload.year,
        Budget.month == payload.month,
    )
    if payload.category_id is None:
        query = query.where(Budget.category_id.is_(None))
    else:
        query = query.where(Budget.category_id == payload.category_id)
    budget = db.scalar(query)

    if budget is None:
        budget = Budget(
            user_id=current_user.id,
            category_id=payload.category_id,
            year=payload.year,
            month=payload.month,
            amount=payload.amount,
        )
        db.add(budget)
    else:
        budget.amount = payload.amount
    db.commit()

    budget = db.scalar(
        select(Budget).options(joinedload(Budget.category)).where(Budget.id == budget.id)
    )
    start, end = _month_range(budget.year, budget.month)
    if budget.category_id is None:
        spent = _spent_overall(db, current_user.id, start, end)
    else:
        spent = _spent_by_category(db, current_user.id, start, end).get(
            budget.category_id, Decimal("0")
        )
    return _build_status(budget, spent)


@router.get("", response_model=BudgetSummary)
def get_budgets(
    year: int = Query(ge=2000, le=2100),
    month: int = Query(ge=1, le=12),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """All budgets for a month with spending, remaining amount and alerts."""
    start, end = _month_range(year, month)
    budgets = db.scalars(
        select(Budget)
        .options(joinedload(Budget.category))
        .where(
            Budget.user_id == current_user.id,
            Budget.year == year,
            Budget.month == month,
        )
    ).all()

    overall_spent = _spent_overall(db, current_user.id, start, end)
    by_category = _spent_by_category(db, current_user.id, start, end)

    items: list[BudgetStatus] = []
    for budget in budgets:
        if budget.category_id is None:
            spent = overall_spent
        else:
            spent = by_category.get(budget.category_id, Decimal("0"))
        items.append(_build_status(budget, spent))

    # Overall budget first, then the rest by highest usage
    items.sort(key=lambda i: (i.category_id is not None, -i.percent_used))
    alerts = [a for a in (_alert_for(i) for i in items) if a is not None]
    return BudgetSummary(year=year, month=month, budgets=items, alerts=alerts)


@router.delete("/{budget_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_budget(
    budget_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    budget = db.scalar(
        select(Budget).where(
            Budget.id == budget_id, Budget.user_id == current_user.id
        )
    )
    if budget is None:
        raise HTTPException(status_code=404, detail="Budget not found")
    db.delete(budget)
    db.commit()