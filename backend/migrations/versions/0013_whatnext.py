"""what kind of book it is, how long, and what the librarians say to whoever chooses what to read next

All three were looked up and written with care, book by book, and come in with ``shelf whatnext``.
What isn't filled in, the app works out itself.

Revision ID: 0013
Revises: 0012
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0013"
down_revision: str | None = "0012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("work", sa.Column("kinds", postgresql.JSONB(), nullable=True))
    op.add_column("work", sa.Column("pages", sa.Integer(), nullable=True))
    op.add_column("work", sa.Column("says", postgresql.JSONB(), nullable=True))


def downgrade() -> None:
    op.drop_column("work", "says")
    op.drop_column("work", "pages")
    op.drop_column("work", "kinds")
