from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import Category, Transaction, User
from app.schemas import CategoryCreate, CategoryOut, CategoryUpdate, TransactionType

router = APIRouter(prefix="/api/categories", tags=["Categories"])


def _get_own_category(db: Session, user: User, category_id: int) -> Category:
    category = db.scalar(
        select(Category).where(
            Category.id == category_id, Category.user_id == user.id
        )
    )
    if category is None:
        raise HTTPException(status_code=404, detail="Category not found")
    return category


def _name_taken(
    db: Session, user: User, name: str, type_: str, exclude_id: int | None = None
) -> bool:
    query = select(Category.id).where(
        Category.user_id == user.id,
        func.lower(Category.name) == name.lower(),
        Category.type == type_,
    )
    if exclude_id is not None:
        query = query.where(Category.id != exclude_id)
    return db.scalar(query) is not None


@router.get("", response_model=list[CategoryOut])
def list_categories(
    type: TransactionType | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = select(Category).where(Category.user_id == current_user.id)
    if type:
        query = query.where(Category.type == type)
    return db.scalars(query.order_by(Category.type, Category.name)).all()


@router.post("", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: CategoryCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if _name_taken(db, current_user, payload.name, payload.type):
        raise HTTPException(
            status_code=400, detail="You already have this category"
        )
    category = Category(
        user_id=current_user.id, name=payload.name, type=payload.type
    )
    db.add(category)
    db.commit()
    db.refresh(category)
    return category


@router.put("/{category_id}", response_model=CategoryOut)
def rename_category(
    category_id: int,
    payload: CategoryUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    category = _get_own_category(db, current_user, category_id)
    if _name_taken(db, current_user, payload.name, category.type, category.id):
        raise HTTPException(
            status_code=400, detail="You already have this category"
        )
    category.name = payload.name
    db.commit()
    db.refresh(category)
    return category


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_category(
    category_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    category = _get_own_category(db, current_user, category_id)
    in_use = db.scalar(
        select(func.count(Transaction.id)).where(
            Transaction.category_id == category.id
        )
    )
    if in_use:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot delete: {in_use} transaction(s) use this category",
        )
    db.delete(category)
    db.commit()