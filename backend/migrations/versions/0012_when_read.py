"""when somebody began and finished a book

A day, a month or a year, as far as they know, or "long ago". What was marked before has neither:
nobody knows when that was.

Revision ID: 0012
Revises: 0011
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0012"
down_revision: str | None = "0011"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("user_book_state", sa.Column("begun", sa.String(length=10), nullable=True))
    op.add_column("user_book_state", sa.Column("finished", sa.String(length=10), nullable=True))


def downgrade() -> None:
    op.drop_column("user_book_state", "finished")
    op.drop_column("user_book_state", "begun")
