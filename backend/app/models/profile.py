import uuid
from sqlalchemy import Column, String, Text, ForeignKey
from app.db.types import GUID, JSONField
from sqlalchemy.orm import relationship
from app.db.base import Base, TimestampMixin


class UserProfile(Base, TimestampMixin):
    __tablename__ = "user_profiles"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    user_id = Column(GUID, ForeignKey("users.id"), nullable=False, unique=True)
    raw_text = Column(Text, nullable=False)
    full_name = Column(String, nullable=True)
    professional_title = Column(String, nullable=True)
    email = Column(String, nullable=True)
    skills = Column(JSONField, nullable=False, default=list)
    experience = Column(JSONField, nullable=False, default=list)
    projects = Column(JSONField, nullable=False, default=list)
    education = Column(JSONField, nullable=False, default=list)
    languages = Column(JSONField, nullable=False, default=list)
    links = Column(JSONField, nullable=False, default=dict)

    user = relationship("User", back_populates="profile")