from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, field_validator

from app.schemas.profile import ExperienceItem, ProjectItem, EducationItem


class CvCreate(BaseModel):
    """Un CV pegado como texto. El que sube archivo va por multipart."""
    name: str
    text: str

    @field_validator("name", "text")
    @classmethod
    def no_vacio(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("No puede ir vacío")
        return v


class CvRename(BaseModel):
    name: str

    @field_validator("name")
    @classmethod
    def no_vacio(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("El nombre no puede ir vacío")
        return v


class CvResponse(BaseModel):
    id: UUID
    name: str
    full_name: str | None
    professional_title: str | None
    skills: list[str]
    experience: list[ExperienceItem]
    projects: list[ProjectItem]
    education: list[EducationItem]
    languages: list[str]
    created_at: datetime

    model_config = {"from_attributes": True}


class CvListItem(BaseModel):
    """Lo que necesita el selector: nombre, cuándo se subió y de qué tamaño es."""
    id: UUID
    name: str
    professional_title: str | None
    skills: list[str]
    created_at: datetime

    model_config = {"from_attributes": True}
