"""a book that was moved by hand keeps its thickness and height

Its box is where it stood in the last photo. Moved, it has none until the next photo, but it is still
as thick and as tall.

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-22
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("placement", sa.Column("size", postgresql.JSONB(), nullable=True))


def downgrade() -> None:
    op.drop_column("placement", "size")
