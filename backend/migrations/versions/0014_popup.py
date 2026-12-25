"""a book as a pop-up book

Three scenes in words, from which the app cuts the paper. They are the same for everybody who has
the book. Without any openings somebody was asked, and nobody knows the book.

Revision ID: 0014
Revises: 0013
Create Date: 2026-12-25
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0014"
down_revision: str | None = "0013"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("work", sa.Column("popup", postgresql.JSONB(), nullable=True))


def downgrade() -> None:
    op.drop_column("work", "popup")
