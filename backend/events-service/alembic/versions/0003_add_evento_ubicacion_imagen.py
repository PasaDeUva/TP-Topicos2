"""add ciudad, provincia e imagen_url a eventos

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-09
"""

import sqlalchemy as sa

from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("eventos", sa.Column("ciudad", sa.String(120), nullable=True))
    op.add_column("eventos", sa.Column("provincia", sa.String(120), nullable=True))
    op.add_column("eventos", sa.Column("imagen_url", sa.String(500), nullable=True))


def downgrade() -> None:
    op.drop_column("eventos", "imagen_url")
    op.drop_column("eventos", "provincia")
    op.drop_column("eventos", "ciudad")
