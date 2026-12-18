"""Database configuration for AI Lead Management System."""

import os
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session
from sqlalchemy import event
from models import Base

# Load environment variables
load_dotenv()

# Database URL - PostgreSQL for production, SQLite for development fallback
DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "sqlite:///./lead_system.db"
)

# Engine configuration
engine_kwargs = {
    "pool_pre_ping": True,
    "pool_recycle": 3600,
}

# If using PostgreSQL
if DATABASE_URL and "postgresql" in DATABASE_URL:
    engine = create_engine(DATABASE_URL, **engine_kwargs)
else:
    # SQLite configuration
    # SQLite configuration
    # Normalize bare "sqlite://" to "sqlite:///" (relative path) without double-applying
    db_url = DATABASE_URL
    if db_url.startswith("sqlite://") and not db_url.startswith("sqlite:///"):
        db_url = db_url.replace("sqlite://", "sqlite:///", 1)
    engine = create_engine(db_url, **engine_kwargs)
    # Enable foreign key support for SQLite
    @event.listens_for(engine, "connect")
    def set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

# Session local
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db():
    """Dependency to get database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def create_db_and_tables():
    """Create all database tables."""
    Base.metadata.create_all(bind=engine)