"""how sharply each book was seen, and how large a slanting one is

``detail`` is photo pixels per millimetre across the spine. With it a better photo of the whole
bookcase can take over from an earlier one, book by book. ``size`` keeps the thickness and height
that were measured along the book: for one that lies at an angle its box doesn't say.

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-22
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("detection", sa.Column("size", postgresql.JSONB(), nullable=True))
    op.add_column("detection", sa.Column("detail", sa.Float(), nullable=True))
    op.add_column("placement", sa.Column("detail", sa.Float(), nullable=True))


def downgrade() -> None:
    op.drop_column("placement", "detail")
    op.drop_column("detection", "detail")
    op.drop_column("detection", "size")
