"""how a book really looks

A sharp spine and cover, made from the published artwork, take the place of the piece of a photo.

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-22
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("copy", sa.Column("art", postgresql.JSONB(), nullable=True))


def downgrade() -> None:
    op.drop_column("copy", "art")
