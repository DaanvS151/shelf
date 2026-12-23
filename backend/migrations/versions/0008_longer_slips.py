"""room for whole sentences on a slip

Revision ID: 0008
Revises: 0007
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0008"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.alter_column("slip", "text", type_=sa.String(length=300), existing_nullable=False)


def downgrade() -> None:
    op.execute("UPDATE slip SET text = left(text, 200)")
    op.alter_column("slip", "text", type_=sa.String(length=200), existing_nullable=False)
