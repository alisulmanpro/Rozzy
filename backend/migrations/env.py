import os

from alembic import context
from sqlalchemy import create_engine

from app.sync.db import Base

target_metadata = Base.metadata
url = os.getenv("ROZZY_DATABASE_URL") or context.config.get_main_option("sqlalchemy.url")


def run_migrations_online():
    engine = create_engine(url)
    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()


run_migrations_online()
