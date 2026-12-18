from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import Category, User
from app.schemas import Token, UserCreate, UserLogin, UserOut
from app.security import create_access_token, hash_password, verify_password
from app.ratelimit import client_ip, login_by_account, login_by_ip

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

DEFAULT_EXPENSE_CATEGORIES = [
    "Food & Dining",
    "Groceries",
    "Transport",
    "Rent",
    "Utilities",
    "Shopping",
    "Entertainment",
    "Health",
    "Education",
    "Travel",
    "Other",
]
DEFAULT_INCOME_CATEGORIES = ["Salary", "Freelance", "Investments", "Gift", "Other"]


def _create_default_categories(db: Session, user_id: int) -> None:
    for name in DEFAULT_EXPENSE_CATEGORIES:
        db.add(Category(user_id=user_id, name=name, type="expense"))
    for name in DEFAULT_INCOME_CATEGORIES:
        db.add(Category(user_id=user_id, name=name, type="income"))


@router.post("/register", response_model=Token, status_code=status.HTTP_201_CREATED)
def register(payload: UserCreate, db: Session = Depends(get_db)):
    email = payload.email.lower()
    existing = db.scalar(select(User).where(User.email == email))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email already exists",
        )

    user = User(
        email=email,
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
    )
    db.add(user)
    db.flush()  # gives the new user an id without committing yet
    _create_default_categories(db, user.id)
    db.commit()
    db.refresh(user)

    return Token(access_token=create_access_token(user.id), user=user)


def _authenticate(db: Session, request: Request, email: str, password: str) -> User:
    """Checks credentials, with a limit on repeated failures."""
    ip = client_ip(request)
    email = email.lower()
    account_key = f"{ip}|{email}"

    login_by_account.check(account_key)
    login_by_ip.check(ip)

    user = db.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(password, user.hashed_password):
        login_by_account.record_failure(account_key)
        login_by_ip.record_failure(ip)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
        )
    login_by_account.reset(account_key)
    return user


@router.post("/login", response_model=Token)
def login(payload: UserLogin, request: Request, db: Session = Depends(get_db)):
    user = _authenticate(db, request, payload.email, payload.password)
    return Token(access_token=create_access_token(user.id), user=user)


@router.post("/token", include_in_schema=False)
def token_for_swagger(
    request: Request,
    form: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    """Used only by the Swagger 'Authorize' button (form login)."""
    user = _authenticate(db, request, form.username, form.password)
    return {"access_token": create_access_token(user.id), "token_type": "bearer"}

@router.get("/me", response_model=UserOut)
def read_me(current_user: User = Depends(get_current_user)):
    return current_user