from tests.conftest import auth, register


def make_tx(client, headers, categories, **overrides):
    body = {
        "category_id": categories[("expense", "Food & Dining")],
        "type": "expense",
        "amount": 100,
        "description": "Lunch",
        "transaction_date": "2026-12-10",
    }
    body.update(overrides)
    return client.post("/api/transactions", json=body, headers=headers)


def test_create_and_list(client, headers, categories):
    res = make_tx(client, headers, categories)
    assert res.status_code == 201
    assert res.json()["category_name"] == "Food & Dining"

    listing = client.get("/api/transactions", headers=headers).json()
    assert listing["total"] == 1
    assert listing["items"][0]["description"] == "Lunch"


def test_category_type_must_match(client, headers, categories):
    res = make_tx(client, headers, categories, type="income")
    assert res.status_code == 400


def test_amount_validation(client, headers, categories):
    assert make_tx(client, headers, categories, amount=-5).status_code == 422
    assert make_tx(client, headers, categories, amount=0).status_code == 422
    assert make_tx(client, headers, categories, amount=10.123).status_code == 422


def test_unknown_category_returns_404(client, headers, categories):
    assert make_tx(client, headers, categories, category_id=99999).status_code == 404


def test_edit_and_delete(client, headers, categories):
    tx_id = make_tx(client, headers, categories).json()["id"]

    
    res = client.put(
        f"/api/transactions/{tx_id}",
        json={
            "category_id": categories[("expense", "Food & Dining")],
            "type": "expense",
            "amount": 250.5,
            "description": "Dinner",
            "transaction_date": "2026-12-11",
        },
        headers=headers,
    )
    assert res.status_code == 200
    assert float(res.json()["amount"]) == 250.5

    assert client.delete(f"/api/transactions/{tx_id}", headers=headers).status_code == 204
    assert client.get(f"/api/transactions/{tx_id}", headers=headers).status_code == 404


def test_search_and_filters_and_totals(client, headers, categories):
    make_tx(client, headers, categories, description="Lunch with friends", amount=500)
    make_tx(
        client, headers, categories,
        category_id=categories[("expense", "Transport")],
        description="Taxi", amount=200, transaction_date="2026-11-15",
    )
    make_tx(
        client, headers, categories,
        category_id=categories[("income", "Salary")],
        type="income", description="Pay", amount=50000, transaction_date="2026-12-01",
    )

    def get(**params):
        return client.get("/api/transactions", params=params, headers=headers).json()

    assert get(search="lunch")["total"] == 1
    assert get(type="income")["total"] == 1
    assert get(start_date="2026-12-01")["total"] == 2
    assert get(category_id=categories[("expense", "Transport")])["total"] == 1

    everything = get()
    assert float(everything["total_income"]) == 50000
    assert float(everything["total_expense"]) == 700


def test_pagination(client, headers, categories):
    for i in range(5):
        make_tx(client, headers, categories, description=f"item {i}")
    page1 = client.get("/api/transactions", params={"page_size": 2}, headers=headers).json()
    page3 = client.get("/api/transactions", params={"page_size": 2, "page": 3}, headers=headers).json()
    assert page1["total"] == 5 and len(page1["items"]) == 2
    assert len(page3["items"]) == 1


def test_users_cannot_see_or_change_each_others_data(client, headers, categories):
    tx_id = make_tx(client, headers, categories).json()["id"]

    other = auth(register(client, email="mallory@example.com", name="Mallory"))
    assert client.get("/api/transactions", headers=other).json()["total"] == 0
    assert client.get(f"/api/transactions/{tx_id}", headers=other).status_code == 404
    assert client.delete(f"/api/transactions/{tx_id}", headers=other).status_code == 404
    assert client.put(
        f"/api/transactions/{tx_id}",
        json={
            "category_id": categories[("expense", "Food & Dining")],
            "type": "expense", "amount": 1,
            "description": "hacked", "transaction_date": "2026-12-10",
        },
        headers=other,
    ).status_code == 404

    # Mallory also can't attach her transaction to Alice's category
    res = client.post(
        "/api/transactions",
        json={
            "category_id": categories[("expense", "Food & Dining")],
            "type": "expense", "amount": 10, "transaction_date": "2026-12-10",
        },
        headers=other,
    )
    assert res.status_code == 404

    # Alice's transaction is untouched
    assert client.get(f"/api/transactions/{tx_id}", headers=headers).json()["description"] == "Lunch"


def test_category_in_use_cannot_be_deleted(client, headers, categories):
    make_tx(client, headers, categories)
    food = categories[("expense", "Food & Dining")]
    assert client.delete(f"/api/categories/{food}", headers=headers).status_code == 400


def test_category_create_rename_delete_and_duplicates(client, headers):
    created = client.post(
        "/api/categories", json={"name": "Pets", "type": "expense"}, headers=headers
    )
    assert created.status_code == 201
    cat_id = created.json()["id"]

    dup = client.post("/api/categories", json={"name": "pets", "type": "expense"}, headers=headers)
    assert dup.status_code == 400

    renamed = client.put(f"/api/categories/{cat_id}", json={"name": "Pet care"}, headers=headers)
    assert renamed.status_code == 200 and renamed.json()["name"] == "Pet care"

    assert client.delete(f"/api/categories/{cat_id}", headers=headers).status_code == 204