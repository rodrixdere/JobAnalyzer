import uuid
from sqlalchemy import Column, String, Text, ForeignKey
from app.db.types import GUID, JSONField
from sqlalchemy.orm import relationship
from app.db.base import Base, TimestampMixin


class Cv(Base, TimestampMixin):
    """Una versión guardada del CV, aparte del perfil.

    El perfil sigue siendo el CV por defecto. Acá viven las versiones adaptadas
    a una empresa o a un rol, para volver a analizar la misma oferta con otra y
    ver cuál puntea mejor. Se guarda ya parseado: el análisis compara contra
    estos campos, no contra el texto crudo.
    """

    __tablename__ = "cvs"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    user_id = Column(GUID, ForeignKey("users.id"), nullable=False, index=True)
    name = Column(String, nullable=False)
    raw_text = Column(Text, nullable=False)
    full_name = Column(String, nullable=True)
    professional_title = Column(String, nullable=True)
    skills = Column(JSONField, nullable=False, default=list)
    experience = Column(JSONField, nullable=False, default=list)
    projects = Column(JSONField, nullable=False, default=list)
    education = Column(JSONField, nullable=False, default=list)
    languages = Column(JSONField, nullable=False, default=list)

    user = relationship("User", back_populates="cvs")
