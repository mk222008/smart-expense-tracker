from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.deps import get_current_user
from app.models import Category, Transaction, User
from app.schemas import (
    TransactionCreate,
    TransactionList,
    TransactionOut,
    TransactionType,
    TransactionUpdate,
)

router = APIRouter(prefix="/api/transactions", tags=["Transactions"])


def _to_out(tx: Transaction) -> TransactionOut:
    return TransactionOut(
        id=tx.id,
        category_id=tx.category_id,
        category_name=tx.category.name,
        type=tx.type,
        amount=tx.amount,
        description=tx.description,
        transaction_date=tx.transaction_date,
        created_at=tx.created_at,
    )


def _validate_category(
    db: Session, user: User, category_id: int, type_: str
) -> Category:
    """The category must belong to this user and match the transaction type."""
    category = db.scalar(
        select(Category).where(
            Category.id == category_id, Category.user_id == user.id
        )
    )
    if category is None:
        raise HTTPException(status_code=404, detail="Category not found")
    if category.type != type_:
        raise HTTPException(
            status_code=400,
            detail=f"Category '{category.name}' is for {category.type}, not {type_}",
        )
    return category


def _get_own_transaction(db: Session, user: User, tx_id: int) -> Transaction:
    tx = db.scalar(
        select(Transaction)
        .options(joinedload(Transaction.category))
        .where(Transaction.id == tx_id, Transaction.user_id == user.id)
    )
    if tx is None:
        raise HTTPException(status_code=404, detail="Transaction not found")
    return tx


@router.get("", response_model=TransactionList)
def list_transactions(
    search: str | None = Query(default=None, max_length=100),
    category_id: int | None = None,
    type: TransactionType | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    filters = [Transaction.user_id == current_user.id]
    if category_id:
        filters.append(Transaction.category_id == category_id)
    if type:
        filters.append(Transaction.type == type)
    if start_date:
        filters.append(Transaction.transaction_date >= start_date)
    if end_date:
        filters.append(Transaction.transaction_date <= end_date)
    if search:
        pattern = f"%{search.strip()}%"
        filters.append(
            or_(
                Transaction.description.ilike(pattern),
                Transaction.category.has(Category.name.ilike(pattern)),
            )
        )

    total = db.scalar(select(func.count(Transaction.id)).where(*filters)) or 0

    # Totals cover ALL transactions matching the filters, not just this page
    sums = db.execute(
        select(Transaction.type, func.coalesce(func.sum(Transaction.amount), 0))
        .where(*filters)
        .group_by(Transaction.type)
    ).all()
    totals = {row[0]: row[1] for row in sums}

    rows = db.scalars(
        select(Transaction)
        .options(joinedload(Transaction.category))
        .where(*filters)
        .order_by(Transaction.transaction_date.desc(), Transaction.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    return TransactionList(
        items=[_to_out(tx) for tx in rows],
        total=total,
        page=page,
        page_size=page_size,
        total_income=totals.get("income", Decimal("0")),
        total_expense=totals.get("expense", Decimal("0")),
    )


@router.post("", response_model=TransactionOut, status_code=status.HTTP_201_CREATED)
def create_transaction(
    payload: TransactionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _validate_category(db, current_user, payload.category_id, payload.type)
    tx = Transaction(user_id=current_user.id, **payload.model_dump())
    db.add(tx)
    db.commit()
    return _to_out(_get_own_transaction(db, current_user, tx.id))


@router.get("/{tx_id}", response_model=TransactionOut)
def get_transaction(
    tx_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return _to_out(_get_own_transaction(db, current_user, tx_id))


@router.put("/{tx_id}", response_model=TransactionOut)
def update_transaction(
    tx_id: int,
    payload: TransactionUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    tx = _get_own_transaction(db, current_user, tx_id)
    _validate_category(db, current_user, payload.category_id, payload.type)
    for field, value in payload.model_dump().items():
        setattr(tx, field, value)
    db.commit()
    return _to_out(_get_own_transaction(db, current_user, tx_id))


@router.delete("/{tx_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_transaction(
    tx_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    tx = _get_own_transaction(db, current_user, tx_id)
    db.delete(tx)
    db.commit()