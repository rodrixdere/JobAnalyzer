from pydantic import BaseModel, field_validator, model_validator
from typing import List, Literal
from uuid import UUID
from datetime import datetime


class BreakdownItem(BaseModel):
    requirement: str
    kind: Literal["must", "nice"]
    weight: int
    status: Literal["met", "partial", "missing"]
    evidence: str
    # Qué clase de requisito es, cuántos años pide y si entra o no al puntaje.
    # Los análisis viejos no traen ninguno de los tres y caen al default:
    # eran todos habilidades y contaban todos.
    category: Literal["skill", "seniority", "logistics"] = "skill"
    years_required: int | None = None
    counts: bool = True


class ReanalyzeRequest(BaseModel):
    """Con qué CV se vuelve a correr una oferta ya analizada. Nulo es el perfil."""
    cv_id: UUID | None = None


class AnalysisCreate(BaseModel):
    """Se analiza pegando el texto de la oferta o pasando el link. Uno de los dos."""
    job_text: str | None = None
    job_url: str | None = None
    cv_id: UUID | None = None

    @field_validator("job_text", "job_url")
    @classmethod
    def blank_to_none(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.strip()
        return v or None

    @model_validator(mode="after")
    def one_source_required(self):
        if not self.job_text and not self.job_url:
            raise ValueError("Mandá el texto de la oferta o un link")
        return self


class AnalysisResponse(BaseModel):
    id: UUID
    user_id: UUID
    job_title: str | None
    company: str | None
    job_text: str
    required_skills: List[str]
    matching_skills: List[str]
    missing_skills: List[str]
    match_score: int
    summary: str
    breakdown: List[BreakdownItem]
    strengths: List[str]
    blockers: List[str]
    source_url: str | None
    cv_id: UUID | None = None
    cv_name: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class AnalysisListItem(BaseModel):
    id: UUID
    job_title: str | None
    company: str | None
    match_score: int
    summary: str
    source_url: str | None
    cv_name: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}
