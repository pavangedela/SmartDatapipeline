import os
from sqlalchemy import create_engine
from sqlalchemy.orm import scoped_session, sessionmaker
from config import Config

engine = create_engine(Config.DATABASE_URL, pool_pre_ping=True)
db_session = scoped_session(sessionmaker(autocommit=False, autoflush=False, bind=engine))

def init_db():
    """Initializes schema tables if running on SQLite or PostgreSQL."""
    from models.pipeline import Base
    Base.metadata.create_all(bind=engine)
