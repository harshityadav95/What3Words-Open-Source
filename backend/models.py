from sqlalchemy import Column, Integer, String, Float, DateTime
from sqlalchemy.sql import func

try:
    from .database import Base
except ImportError:
    from database import Base

class Geocode(Base):
    __tablename__ = "geocodes"

    id = Column(Integer, primary_key=True, index=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    word1 = Column(String, nullable=False)
    word2 = Column(String, nullable=False)
    word3 = Column(String, nullable=False)

class Favorite(Base):
    __tablename__ = "favorites"

    id = Column(Integer, primary_key=True, index=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    word1 = Column(String, nullable=False)
    word2 = Column(String, nullable=False)
    word3 = Column(String, nullable=False)
    name = Column(String, nullable=False)
    mode = Column(String, nullable=False, default="global")
    created_at = Column(DateTime(timezone=True), server_default=func.now())

class History(Base):
    __tablename__ = "history"

    id = Column(Integer, primary_key=True, index=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    word1 = Column(String, nullable=False)
    word2 = Column(String, nullable=False)
    word3 = Column(String, nullable=False)
    mode = Column(String, nullable=False, default="global")
    queried_at = Column(DateTime(timezone=True), server_default=func.now())