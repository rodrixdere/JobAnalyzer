"""key de groq por usuario

Revision ID: a3f9c2d17b40
Revises: 5e1c0a9d7b21
Create Date: 2026-12-04 13:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a3f9c2d17b40'
down_revision: Union[str, Sequence[str], None] = '5e1c0a9d7b21'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Cifrada con app.core.cifrado: nunca se guarda ni se devuelve en claro.
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.add_column(sa.Column('groq_api_key', sa.String(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.drop_column('groq_api_key')
