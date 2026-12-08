"""Task 17: the cloud database. SQLite for dev and tests, PostgreSQL in production (ROZZY_DATABASE_URL)."""
import os

from sqlalchemy import Column, Index, Integer, String, Text, UniqueConstraint, create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

DATABASE_URL = os.getenv("ROZZY_DATABASE_URL", "sqlite:///./rozzy_sync.db")


class Base(DeclarativeBase):
    pass


class Shop(Base):
    """One row per shop. The token is shown once to the phone; only its hash is stored."""
    __tablename__ = "shops"
    id = Column(String(64), primary_key=True)
    name = Column(String(200), nullable=False)
    token_hash = Column(String(64), nullable=False)
    created_at = Column(String(40), nullable=False)


class SyncRecord(Base):
    """One synced thing (a product, a bill ...). `seq` grows with every change: devices pull `seq > cursor`."""
    __tablename__ = "sync_records"
    seq = Column(Integer, primary_key=True, autoincrement=True)
    shop_id = Column(String(64), nullable=False)
    entity = Column(String(32), nullable=False)
    entity_id = Column(String(64), nullable=False)
    updated_at = Column(String(40), nullable=False)
    payload = Column(Text, nullable=False)
    __table_args__ = (
        UniqueConstraint("shop_id", "entity", "entity_id", name="uq_sync_record"),
        Index("ix_sync_shop_seq", "shop_id", "seq"),
        {"sqlite_autoincrement": True},     # a deleted last row must never hand its seq out again
    )


class TrainingSample(Base):
    """Consented, scrubbed voice samples for retraining (the data flywheel). Never joined to a shop or a person."""
    __tablename__ = "training_samples"
    id = Column(Integer, primary_key=True, autoincrement=True)
    created_at = Column(String(40), nullable=False)
    text = Column(String(2000), nullable=False)
    final_items = Column(Text, nullable=False)


def make_engine(url=None):
    url = url or DATABASE_URL
    kwargs = {"connect_args": {"check_same_thread": False}} if url.startswith("sqlite") else {"pool_size": int(os.getenv("ROZZY_DB_POOL", "5")), "max_overflow": 5, "pool_pre_ping": True}
    return create_engine(url, **kwargs)


engine = make_engine()
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


def init_dev_database():
    """Dev and tests only: create the tables directly. Production runs `alembic upgrade head`."""
    Base.metadata.create_all(engine)
