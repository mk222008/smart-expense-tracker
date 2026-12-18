import os

# Must be set BEFORE the app is imported, so the app uses the test database.
os.environ["DB_NAME"] = "expense_tracker_test"
os.environ["ENVIRONMENT"] = "development"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.config import settings
from app.database import Base, engine
from app import models  # noqa: F401  (registers the tables)
from app.main import app
from app import ratelimit

# Safety net: refuse to run against anything but the test database
assert settings.DB_NAME == "expense_tracker_test", "Tests must use the test database"
assert not settings.DATABASE_URL, "Remove DATABASE_URL from the environment before testing"


@pytest.fixture(scope="session", autouse=True)
def create_tables():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield
    Base.metadata.drop_all(engine)


@pytest.fixture(autouse=True)
def clean_state():
    """Empty every table and the rate limiter before each test."""
    with engine.begin() as conn:
        conn.execute(
            text("TRUNCATE users, categories, transactions, budgets RESTART IDENTITY CASCADE")
        )
    ratelimit.login_by_account._failures.clear()
    ratelimit.login_by_ip._failures.clear()
    yield


@pytest.fixture
def client():
    return TestClient(app)


def register(client, email="alice@example.com", name="Alice", password="password1"):
    res = client.post(
        "/api/auth/register",
        json={"email": email, "full_name": name, "password": password},
    )
    assert res.status_code == 201, res.text
    return res.json()["access_token"]


def auth(token):
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def token(client):
    return register(client)


@pytest.fixture
def headers(token):
    return auth(token)


@pytest.fixture
def categories(client, headers):
    """Returns {('expense', 'Food & Dining'): id, ...} for the logged-in user."""
    rows = client.get("/api/categories", headers=headers).json()
    return {(c["type"], c["name"]): c["id"] for c in rows}