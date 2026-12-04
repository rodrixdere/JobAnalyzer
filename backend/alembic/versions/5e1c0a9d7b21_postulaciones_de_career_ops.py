"""postulaciones de career-ops

Revision ID: 5e1c0a9d7b21
Revises: c4a71e6b83f2
Create Date: 2026-11-26 15:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '5e1c0a9d7b21'
down_revision: Union[str, Sequence[str], None] = 'c4a71e6b83f2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('job_applications', schema=None) as batch_op:
        batch_op.add_column(sa.Column('career_ops_id', sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column('career_ops_status', sa.String(), nullable=True))
        batch_op.create_index(batch_op.f('ix_job_applications_career_ops_id'), ['career_ops_id'], unique=False)


def downgrade() -> None:
    with op.batch_alter_table('job_applications', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_job_applications_career_ops_id'))
        batch_op.drop_column('career_ops_status')
        batch_op.drop_column('career_ops_id')
