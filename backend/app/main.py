from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.routers import analytics, auth, budgets, categories, predictions, reports, transactions

app = FastAPI(
    title="Smart Expense & Budget Tracker API",
    description="Backend for the Smart Expense & Budget Tracker.",
    version="1.0.0",
    # Hide the interactive docs when deployed
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None if settings.is_production else "/redoc",
    openapi_url=None if settings.is_production else "/openapi.json",
)

# Allow the React frontend to call this API
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)







app.include_router(auth.router)
app.include_router(categories.router)
app.include_router(transactions.router)
app.include_router(budgets.router)
app.include_router(analytics.router)
app.include_router(predictions.router)
app.include_router(reports.router)

@app.get("/")
def root():
    return {"message": "Smart Expense & Budget Tracker API is running"}


@app.get("/health")
def health_check(db: Session = Depends(get_db)):
    """Confirms the API can talk to PostgreSQL."""
    version = db.execute(text("SELECT version()")).scalar()
    return {"status": "ok", "database": "connected", "postgres_version": version}