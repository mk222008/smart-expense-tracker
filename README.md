# Smart Expense & Budget Tracker

A full-stack personal finance app. Track income and expenses, set monthly budgets with overspending alerts, see analytics and insights, get a machine-learning estimate of next month's spending, and export reports as CSV or PDF.

## Features

- **Authentication:** register and log in with JWT tokens and bcrypt-hashed passwords; login attempts are rate limited
- **Transactions:** add, edit, delete, search, filter by type, category and date, with pagination and totals
- **Budgets:** overall and per-category monthly limits with warnings at 80% and exceeded alerts at 100%
- **Analytics:** monthly trend, category breakdown and rule-based insights
- **Predictions:** linear regression forecast of next month's spending, clearly labelled as an estimate, with a safeguard when there is too little data
- **Reports:** CSV export (protected against spreadsheet formula injection) and a monthly PDF report
- **Data isolation:** every user only ever sees their own data

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS, Recharts, React Router, Axios |
| Backend | FastAPI, SQLAlchemy 2, Alembic, Pydantic |
| Database | PostgreSQL |
| ML and reports | pandas, scikit-learn, ReportLab |
| Testing | pytest (37 backend tests) |

## Project structure

```text
smart-expense-tracker/
├── backend/
│   ├── app/          # FastAPI app: models, routers, security, ML
│   ├── alembic/      # database migrations
│   └── tests/        # pytest suite
└── frontend/
    └── src/          # React app: pages, components, API client
```

## Run it locally

### Prerequisites
Python 3.10 to 3.12, Node.js 18 or higher, PostgreSQL 14 or higher.

### 1. Database
Create an empty database named `expense_tracker`.

### 2. Backend

```powershell
cd backend
py -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env`: set `DB_PORT`, `DB_PASSWORD`, and a random `SECRET_KEY`:

```powershell
python -c "import secrets; print(secrets.token_hex(32))"
```

Then create the tables and start the server:

```powershell
alembic upgrade head
uvicorn app.main:app --reload
```

The API runs at http://localhost:8000 and the interactive docs are at http://localhost:8000/docs.

### 3. Frontend

```powershell
cd frontend
npm install
npm run dev
```

The app runs at http://localhost:5173.

## Tests

Create a second empty database named `expense_tracker_test`, then:

```powershell
cd backend
pytest
```

The tests use the test database only, and the suite refuses to run against any other database.

## Security notes

- Passwords are hashed with bcrypt and never returned by the API
- Secrets live in `.env` files, which are excluded from git
- All queries are scoped to the logged-in user
- Known limitation: the login rate limiter keeps its counts in memory, so it resets when the server restarts

## Author

Built by Mihika Khandelwal