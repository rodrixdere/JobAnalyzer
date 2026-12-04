import uuid
from sqlalchemy import Column, String, Date, ForeignKey, Text, Integer
from app.db.types import GUID, JSONField
from sqlalchemy.orm import relationship
from app.db.base import Base, TimestampMixin


class JobApplication(Base, TimestampMixin):
    __tablename__ = "job_applications"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    user_id = Column(GUID, ForeignKey("users.id"), nullable=False, index=True)
    job_title = Column(String, nullable=False)
    company = Column(String, nullable=False)
    status = Column(String, nullable=False, default="Inbox")
    type = Column(String, nullable=True)
    date_applied = Column(Date, nullable=True)
    interview_date = Column(Date, nullable=True)
    deadline = Column(Date, nullable=True)
    keywords = Column(JSONField, nullable=False, default=list)
    link = Column(String, nullable=True)
    notes = Column(Text, nullable=True)
    # De que analisis salio esta postulacion, cuando se creo desde uno. Queda en
    # NULL si el analisis se borra: el historial de postulaciones no depende de
    # que el analisis siga existiendo.
    analysis_id = Column(GUID, ForeignKey("analyses.id", ondelete="SET NULL"), nullable=True)
    # Número de fila en el tracker de career-ops. Las postulaciones que vienen de ahí
    # las maneja la sincronización; las cargadas a mano quedan en NULL y no se tocan.
    career_ops_id = Column(Integer, nullable=True, index=True)
    # Estado tal cual lo dice career-ops: tiene más matices (Responded, Assessment)
    # que el de acá, y es contra este que se detecta un cambio.
    career_ops_status = Column(String, nullable=True)

    user = relationship("User", back_populates="job_applications")