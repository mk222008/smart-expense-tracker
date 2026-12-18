import csv
import io
from datetime import date

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response, StreamingResponse
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.deps import get_current_user
from app.models import Budget, Category, Transaction, User
from app.schemas import TransactionType

router = APIRouter(prefix="/api/reports", tags=["Reports"])


def _month_range(year: int, month: int) -> tuple[date, date]:
    start = date(year, month, 1)
    end = date(year + 1, 1, 1) if month == 12 else date(year, month + 1, 1)
    return start, end


def _safe_cell(value: str | None) -> str:
    """Stop spreadsheet apps from running text such as =SUM(...) as a formula."""
    if value and value[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + value
    return value or ""


@router.get("/transactions.csv")
def export_csv(
    start_date: date | None = None,
    end_date: date | None = None,
    type: TransactionType | None = None,
    category_id: int | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    filters = [Transaction.user_id == current_user.id]
    if start_date:
        filters.append(Transaction.transaction_date >= start_date)
    if end_date:
        filters.append(Transaction.transaction_date <= end_date)
    if type:
        filters.append(Transaction.type == type)
    if category_id:
        filters.append(Transaction.category_id == category_id)

    rows = db.scalars(
        select(Transaction)
        .options(joinedload(Transaction.category))
        .where(*filters)
        .order_by(Transaction.transaction_date, Transaction.id)
    ).all()

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["Date", "Type", "Category", "Amount", "Description"])
    for tx in rows:
        writer.writerow(
            [
                tx.transaction_date.isoformat(),
                tx.type,
                _safe_cell(tx.category.name),
                f"{tx.amount:.2f}",
                _safe_cell(tx.description),
            ]
        )

    # utf-8-sig adds a BOM so Excel shows special characters correctly
    content = buffer.getvalue().encode("utf-8-sig")
    return StreamingResponse(
        iter([content]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="transactions.csv"'},
    )


@router.get("/category-report")
def category_report(
    start_date: date | None = None,
    end_date: date | None = None,
    type: TransactionType = "expense",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Totals and counts per category for a date range."""
    filters = [Transaction.user_id == current_user.id, Transaction.type == type]
    if start_date:
        filters.append(Transaction.transaction_date >= start_date)
    if end_date:
        filters.append(Transaction.transaction_date <= end_date)

    rows = db.execute(
        select(
            Category.name,
            func.sum(Transaction.amount),
            func.count(Transaction.id),
        )
        .join(Category, Category.id == Transaction.category_id)
        .where(*filters)
        .group_by(Category.name)
        .order_by(func.sum(Transaction.amount).desc())
    ).all()

    total = sum(r[1] for r in rows) if rows else 0
    return {
        "type": type,
        "start_date": start_date,
        "end_date": end_date,
        "total": total,
        "categories": [
            {
                "category": r[0],
                "total": r[1],
                "count": r[2],
                "percent": round(float(r[1] / total * 100), 1) if total else 0.0,
            }
            for r in rows
        ],
    }


def _table(data, col_widths, header_color="#4F46E5"):
    table = Table(data, colWidths=col_widths, repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(header_color)),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F3F4F6")]),
                ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#D1D5DB")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ]
        )
    )
    return table


def _escape(text: str | None) -> str:
    """reportlab Paragraphs read mini-HTML, so escape user text."""
    return (text or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


@router.get("/monthly.pdf")
def monthly_pdf(
    year: int = Query(ge=2000, le=2100),
    month: int = Query(ge=1, le=12),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    start, end = _month_range(year, month)

    txs = db.scalars(
        select(Transaction)
        .options(joinedload(Transaction.category))
        .where(
            Transaction.user_id == current_user.id,
            Transaction.transaction_date >= start,
            Transaction.transaction_date < end,
        )
        .order_by(Transaction.transaction_date, Transaction.id)
    ).all()

    income = sum((t.amount for t in txs if t.type == "income"), 0)
    expense = sum((t.amount for t in txs if t.type == "expense"), 0)
    savings = income - expense
    rate = f"{(savings / income * 100):.1f}%" if income else "n/a"

    by_cat: dict[str, float] = {}
    for t in txs:
        if t.type == "expense":
            by_cat[t.category.name] = by_cat.get(t.category.name, 0) + t.amount
    by_cat_sorted = sorted(by_cat.items(), key=lambda kv: kv[1], reverse=True)

    budgets = db.scalars(
        select(Budget)
        .options(joinedload(Budget.category))
        .where(
            Budget.user_id == current_user.id,
            Budget.year == year,
            Budget.month == month,
        )
    ).all()

    styles = getSampleStyleSheet()
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm,
        topMargin=16 * mm, bottomMargin=16 * mm,
        title=f"Monthly report {year}-{month:02d}",
    )
    story = [
        Paragraph("Smart Expense & Budget Tracker", styles["Title"]),
        Paragraph(
            f"Monthly report: {date(year, month, 1):%B %Y} for {_escape(current_user.full_name)}",
            styles["Normal"],
        ),
        Spacer(1, 8 * mm),
        Paragraph("Summary", styles["Heading2"]),
        _table(
            [
                ["Total income", f"{income:.2f}"],
                ["Total expenses", f"{expense:.2f}"],
                ["Savings", f"{savings:.2f}"],
                ["Savings rate", rate],
            ],
            [60 * mm, 40 * mm],
            header_color="#111827",
        ),
        Spacer(1, 6 * mm),
        Paragraph("Spending by category", styles["Heading2"]),
    ]

    if by_cat_sorted:
        rows = [["Category", "Amount", "Share"]] + [
            [_escape(name), f"{amt:.2f}", f"{(amt / expense * 100):.1f}%"]
            for name, amt in by_cat_sorted
        ]
        story.append(_table(rows, [80 * mm, 40 * mm, 30 * mm]))
    else:
        story.append(Paragraph("No expenses this month.", styles["Normal"]))

    story += [Spacer(1, 6 * mm), Paragraph("Budgets", styles["Heading2"])]
    if budgets:
        rows = [["Budget", "Limit", "Spent", "Remaining"]]
        for b in budgets:
            if b.category_id is None:
                name, spent = "Overall", expense
            else:
                name, spent = b.category.name, by_cat.get(b.category.name, 0)
            rows.append([_escape(name), f"{b.amount:.2f}", f"{spent:.2f}", f"{(b.amount - spent):.2f}"])
        story.append(_table(rows, [60 * mm, 35 * mm, 35 * mm, 35 * mm]))
    else:
        story.append(Paragraph("No budgets set for this month.", styles["Normal"]))

    story += [Spacer(1, 6 * mm), Paragraph("Transactions", styles["Heading2"])]
    if txs:
        rows = [["Date", "Type", "Category", "Amount", "Description"]] + [
            [
                t.transaction_date.isoformat(),
                t.type,
                _escape(t.category.name),
                f"{t.amount:.2f}",
                Paragraph(_escape(t.description), styles["BodyText"]),
            ]
            for t in txs
        ]
        story.append(_table(rows, [24 * mm, 20 * mm, 38 * mm, 25 * mm, 67 * mm]))
    else:
        story.append(Paragraph("No transactions this month.", styles["Normal"]))

    doc.build(story)
    return Response(
        content=buffer.getvalue(),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="report-{year}-{month:02d}.pdf"'
        },
    )