"""preferencias cliente

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-13
"""

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "preferencias_cliente",
        sa.Column("cliente_id", UUID(as_uuid=True), primary_key=True),
        sa.Column("texto", sa.String(length=200), nullable=True),
        sa.Column("lugar", sa.String(length=120), nullable=True),
        sa.Column("fecha_desde", sa.Date(), nullable=True),
        sa.Column("fecha_hasta", sa.Date(), nullable=True),
        sa.Column("tipo_modalidad", sa.String(length=32), nullable=True),
        sa.Column(
            "actualizado_en",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )


def downgrade() -> None:
    op.drop_table("preferencias_cliente")
