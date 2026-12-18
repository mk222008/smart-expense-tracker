import pandas as pd
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session
from datetime import date

from app.database import get_db
from app.deps import get_current_user
from app.ml import MIN_MONTHS, predict_expenses
from app.models import Transaction, User

router = APIRouter(prefix="/api/predictions", tags=["Predictions"])


@router.get("/expenses")
def expense_prediction(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Predict next month's spending from this user's transaction history."""
    rows = db.execute(
        select(Transaction.transaction_date, Transaction.amount).where(
            Transaction.user_id == current_user.id,
            Transaction.type == "expense",
        )
    ).all()
    data = [(r[0], float(r[1])) for r in rows]

    result = predict_expenses(data, pd.Period(date.today(), freq="M"))
    return {
        "status": result.status,
        "is_estimate": True,
        "method": "Linear regression (scikit-learn)",
        "min_months_required": MIN_MONTHS,
        "message": result.message,
        "confidence_note": (
            "This is a statistical estimate from past spending. "
            "Real spending can differ."
        ),
        "history": result.history,
        "next_month": result.next_month,
    }