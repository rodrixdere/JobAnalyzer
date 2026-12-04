import uuid
from sqlalchemy import Column, String, Text, Integer, ForeignKey
from app.db.types import GUID, JSONField
from sqlalchemy.orm import relationship
from app.db.base import Base, TimestampMixin


class Analysis(Base, TimestampMixin):
    __tablename__ = "analyses"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    user_id = Column(GUID, ForeignKey("users.id"), nullable=False, index=True)
    job_title = Column(String, nullable=True)
    company = Column(String, nullable=True)
    job_text = Column(Text, nullable=False)
    required_skills = Column(JSONField, nullable=False, default=list)
    matching_skills = Column(JSONField, nullable=False, default=list)
    missing_skills = Column(JSONField, nullable=False, default=list)
    match_score = Column(Integer, nullable=False)
    summary = Column(Text, nullable=False)
    breakdown = Column(JSONField, nullable=False, default=list)
    strengths = Column(JSONField, nullable=False, default=list)
    blockers = Column(JSONField, nullable=False, default=list)
    source_url = Column(String, nullable=True)

    # Con qué CV se corrió. Nulo es el perfil. El nombre se copia además del id
    # porque borrar un CV no tiene que dejar el historial sin saber qué se usó.
    cv_id = Column(GUID, ForeignKey("cvs.id", ondelete="SET NULL"), nullable=True)
    cv_name = Column(String, nullable=True)

    # El primer análisis de la oferta. Lo llenan los re-análisis y es lo que
    # los mantiene en el mismo grupo del historial aunque el modelo escriba el
    # puesto distinto en cada corrida.
    root_id = Column(GUID, ForeignKey("analyses.id", ondelete="SET NULL"), nullable=True)

    user = relationship("User", back_populates="analyses")