"""how far somebody has got in a book

In their own words, a chapter or a page: "he has just reached the city".

Revision ID: 0013
Revises: 0012
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0013"
down_revision: str | None = "0012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("user_book_state", sa.Column("reached", sa.String(length=200), nullable=True))


def downgrade() -> None:
    op.drop_column("user_book_state", "reached")
