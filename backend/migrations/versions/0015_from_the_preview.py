"""what a library from the preview knows, and the server had no place for

How many subjects the catalogue has for a book, which says how well known it is; only the best six of
them come along. And what an ornament is, when no photo tells.

Revision ID: 0015
Revises: 0014
Create Date: 2026-12-29
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0015"
down_revision: str | None = "0014"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("work", sa.Column("known", sa.Integer(), nullable=True))
    op.add_column("placement", sa.Column("what", sa.String(500), nullable=True))


def downgrade() -> None:
    op.drop_column("placement", "what")
    op.drop_column("work", "known")
