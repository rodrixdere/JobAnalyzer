from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel


class HistoryAnalysis(BaseModel):
    id: UUID
    match_score: int
    cv_name: str | None = None
    created_at: datetime


class HistoryApplication(BaseModel):
    id: UUID
    status: str
    date_applied: date | None


class HistoryEntry(BaseModel):
    key: str
    job_title: str | None
    company: str | None
    source_url: str | None
    summary: str
    latest_score: int
    first_score: int
    # El mejor de todos los analisis de la oferta, que es el que se muestra.
    best_score: int
    best_id: UUID
    best_cv_name: str | None = None
    delta: int
    analyses: list[HistoryAnalysis]
    application: HistoryApplication | None
