"""a picture of each bookcase as it stands in its room

``view`` keeps the 3D view by day and in the evening, for screens that have no time to draw it:
``{"day": {"image": key, "of": mark}, "evening": ...}``. The mark says what stood on the shelves.

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-22
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("unit", sa.Column("view", postgresql.JSONB(), nullable=True))


def downgrade() -> None:
    op.drop_column("unit", "view")
