from datetime import date, datetime
from decimal import Decimal
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

TransactionType = Literal["income", "expense"]


# ---------- Users and auth ----------
class UserCreate(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=72)

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        return value.strip()

    @field_validator("password")
    @classmethod
    def password_strength(cls, value: str) -> str:
        if not any(c.isalpha() for c in value) or not any(c.isdigit() for c in value):
            raise ValueError("Password must contain at least one letter and one number")
        return value


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    full_name: str
    created_at: datetime


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# ---------- Categories ----------
class CategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    type: TransactionType

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Category name cannot be empty")
        return value


class CategoryUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=80)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Category name cannot be empty")
        return value


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    type: TransactionType


# ---------- Transactions ----------
class TransactionCreate(BaseModel):
    category_id: int
    type: TransactionType
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    description: Optional[str] = Field(default=None, max_length=255)
    transaction_date: date

    @field_validator("description")
    @classmethod
    def clean_description(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        value = value.strip()
        return value or None


class TransactionUpdate(TransactionCreate):
    """Same fields as create. Edits send the full transaction."""


class TransactionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    category_id: int
    category_name: str
    type: TransactionType
    amount: Decimal
    description: Optional[str]
    transaction_date: date
    created_at: datetime


class TransactionList(BaseModel):
    items: list[TransactionOut]
    total: int
    page: int
    page_size: int
    total_income: Decimal
    total_expense: Decimal


# ---------- Budgets ----------
class BudgetSet(BaseModel):
    """Create or update a budget. category_id empty means the overall budget."""

    category_id: Optional[int] = None
    year: int = Field(ge=2000, le=2100)
    month: int = Field(ge=1, le=12)
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)


class BudgetStatus(BaseModel):
    id: int
    category_id: Optional[int]
    category_name: str  # "Overall" for the whole-month budget
    year: int
    month: int
    budget_amount: Decimal
    spent: Decimal
    remaining: Decimal  # negative when overspent
    percent_used: float
    status: Literal["ok", "warning", "exceeded"]


class BudgetAlert(BaseModel):
    category_name: str
    status: Literal["warning", "exceeded"]
    percent_used: float
    message: str


class BudgetSummary(BaseModel):
    year: int
    month: int
    budgets: list[BudgetStatus]
    alerts: list[BudgetAlert]