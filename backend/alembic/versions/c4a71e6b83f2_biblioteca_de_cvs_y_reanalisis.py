"""biblioteca de cvs y reanalisis

Revision ID: c4a71e6b83f2
Revises: 0d5f4a4672bf
Create Date: 2026-08-30 12:10:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

import app.db.types


# revision identifiers, used by Alembic.
revision: str = 'c4a71e6b83f2'
down_revision: Union[str, Sequence[str], None] = '0d5f4a4672bf'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

JSON_FIELD = sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), 'postgresql')


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'cvs',
        sa.Column('id', app.db.types.GUID(), nullable=False),
        sa.Column('user_id', app.db.types.GUID(), nullable=False),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('raw_text', sa.Text(), nullable=False),
        sa.Column('full_name', sa.String(), nullable=True),
        sa.Column('professional_title', sa.String(), nullable=True),
        sa.Column('skills', JSON_FIELD, nullable=False),
        sa.Column('experience', JSON_FIELD, nullable=False),
        sa.Column('projects', JSON_FIELD, nullable=False),
        sa.Column('education', JSON_FIELD, nullable=False),
        sa.Column('languages', JSON_FIELD, nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    with op.batch_alter_table('cvs', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_cvs_user_id'), ['user_id'], unique=False)

    with op.batch_alter_table('analyses', schema=None) as batch_op:
        batch_op.add_column(sa.Column('cv_id', app.db.types.GUID(), nullable=True))
        batch_op.add_column(sa.Column('cv_name', sa.String(), nullable=True))
        batch_op.add_column(sa.Column('root_id', app.db.types.GUID(), nullable=True))
        batch_op.create_foreign_key('fk_analyses_cv', 'cvs', ['cv_id'], ['id'], ondelete='SET NULL')
        batch_op.create_foreign_key('fk_analyses_root', 'analyses', ['root_id'], ['id'], ondelete='SET NULL')


def downgrade() -> None:
    """Downgrade schema."""
    with op.batch_alter_table('analyses', schema=None) as batch_op:
        batch_op.drop_constraint('fk_analyses_root', type_='foreignkey')
        batch_op.drop_constraint('fk_analyses_cv', type_='foreignkey')
        batch_op.drop_column('root_id')
        batch_op.drop_column('cv_name')
        batch_op.drop_column('cv_id')

    with op.batch_alter_table('cvs', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_cvs_user_id'))

    op.drop_table('cvs')
