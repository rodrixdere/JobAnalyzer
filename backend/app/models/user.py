import uuid
from sqlalchemy import Column, String, Boolean, DateTime
from app.db.types import GUID
from sqlalchemy.orm import relationship
from app.db.base import Base, TimestampMixin
from datetime import datetime, timezone


class User(Base, TimestampMixin):
    __tablename__ = "users"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    email = Column(String, unique=True, nullable=False, index=True)
    password = Column(String, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    is_admin = Column(Boolean, default=False, nullable=False)
    last_seen = Column(DateTime(timezone=True), nullable=True)
    # Cifrada (app.core.cifrado). Con ella se pagan sus propios análisis.
    groq_api_key = Column(String, nullable=True)

    profile = relationship("UserProfile", back_populates="user", uselist=False)
    cvs = relationship("Cv", back_populates="user")
    analyses = relationship("Analysis", back_populates="user")
    job_applications = relationship("JobApplication", back_populates="user")