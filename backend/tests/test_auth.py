from tests.conftest import auth, register


def test_register_creates_user_and_default_categories(client):
    token = register(client)
    cats = client.get("/api/categories", headers=auth(token)).json()
    assert len(cats) == 16
    assert sum(c["type"] == "expense" for c in cats) == 11
    assert sum(c["type"] == "income" for c in cats) == 5


def test_register_duplicate_email_rejected(client):
    register(client)
    res = client.post(
        "/api/auth/register",
        json={"email": "ALICE@example.com", "full_name": "Alice", "password": "password1"},
    )
    assert res.status_code == 400


def test_register_validation(client):
    base = {"email": "bob@example.com", "full_name": "Bob"}
    assert client.post("/api/auth/register", json={**base, "password": "short1"}).status_code == 422
    assert client.post("/api/auth/register", json={**base, "password": "onlyletters"}).status_code == 422
    assert client.post("/api/auth/register", json={**base, "password": "12345678"}).status_code == 422
    assert client.post(
        "/api/auth/register", json={**base, "email": "not-an-email", "password": "password1"}
    ).status_code == 422


def test_password_is_stored_hashed(client):
    from sqlalchemy import text
    from app.database import engine

    register(client)
    with engine.connect() as conn:
        stored = conn.execute(text("SELECT hashed_password FROM users")).scalar()
    assert stored != "password1"
    assert stored.startswith("$2")


def test_login_success_and_me(client):
    register(client)
    res = client.post(
        "/api/auth/login", json={"email": "alice@example.com", "password": "password1"}
    )
    assert res.status_code == 200
    token = res.json()["access_token"]
    me = client.get("/api/auth/me", headers=auth(token))
    assert me.status_code == 200
    assert me.json()["email"] == "alice@example.com"
    assert "hashed_password" not in me.json()


def test_login_wrong_password(client):
    register(client)
    res = client.post(
        "/api/auth/login", json={"email": "alice@example.com", "password": "wrongpass1"}
    )
    assert res.status_code == 401


def test_login_unknown_email(client):
    res = client.post(
        "/api/auth/login", json={"email": "nobody@example.com", "password": "password1"}
    )
    assert res.status_code == 401


def test_protected_routes_need_a_token(client):
    for path in [
        "/api/auth/me",
        "/api/categories",
        "/api/transactions",
        "/api/budgets?year=2026&month=12",
        "/api/analytics/summary?year=2026&month=12",
        "/api/predictions/expenses",
        "/api/reports/transactions.csv",
    ]:
        assert client.get(path).status_code == 401, path


def test_invalid_token_rejected(client):
    res = client.get("/api/auth/me", headers=auth("not.a.real.token"))
    assert res.status_code == 401


def test_login_rate_limit(client):
    register(client)
    body = {"email": "alice@example.com", "password": "wrongpass1"}
    for _ in range(5):
        assert client.post("/api/auth/login", json=body).status_code == 401
    assert client.post("/api/auth/login", json=body).status_code == 429
    # Even the right password is refused while blocked
    good = {"email": "alice@example.com", "password": "password1"}
    assert client.post("/api/auth/login", json=good).status_code == 429


def test_successful_login_clears_failure_count(client):
    register(client)
    bad = {"email": "alice@example.com", "password": "wrongpass1"}
    good = {"email": "alice@example.com", "password": "password1"}
    for _ in range(4):
        client.post("/api/auth/login", json=bad)
    assert client.post("/api/auth/login", json=good).status_code == 200
    for _ in range(4):
        assert client.post("/api/auth/login", json=bad).status_code == 401