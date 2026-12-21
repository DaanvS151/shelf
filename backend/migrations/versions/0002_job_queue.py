"""job queue

Procrastinate keeps its jobs in Postgres. Its tables and functions live in their own schema,
so they stay out of the way of ours (and of Alembic's autogenerate).

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-21
"""

from collections.abc import Sequence

from alembic import op
from procrastinate.schema import SchemaManager

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    sql = SchemaManager.get_schema().replace("%", "%%")
    op.execute("CREATE SCHEMA queue")
    op.execute("SET LOCAL search_path TO queue, public")
    op.get_bind().exec_driver_sql(sql)
    op.execute("SET LOCAL search_path TO public")


def downgrade() -> None:
    op.execute("DROP SCHEMA queue CASCADE")
