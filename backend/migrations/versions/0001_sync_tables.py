"""sync tables: shops, sync_records, training_samples (Task 17)

Revision ID: 0001
Revises:
"""
from alembic import op
import sqlalchemy as sa

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "shops",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("token_hash", sa.String(64), nullable=False),
        sa.Column("created_at", sa.String(40), nullable=False),
    )
    op.create_table(
        "sync_records",
        sa.Column("seq", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("shop_id", sa.String(64), nullable=False),
        sa.Column("entity", sa.String(32), nullable=False),
        sa.Column("entity_id", sa.String(64), nullable=False),
        sa.Column("updated_at", sa.String(40), nullable=False),
        sa.Column("payload", sa.Text, nullable=False),
        sa.UniqueConstraint("shop_id", "entity", "entity_id", name="uq_sync_record"),
        sqlite_autoincrement=True,
    )
    op.create_index("ix_sync_shop_seq", "sync_records", ["shop_id", "seq"])
    op.create_table(
        "training_samples",
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("created_at", sa.String(40), nullable=False),
        sa.Column("text", sa.String(2000), nullable=False),
        sa.Column("final_items", sa.Text, nullable=False),
    )


def downgrade():
    op.drop_table("training_samples")
    op.drop_index("ix_sync_shop_seq", table_name="sync_records")
    op.drop_table("sync_records")
    op.drop_table("shops")
