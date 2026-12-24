"""Remember pairs that were rejected

Revision ID: 011
Revises: 010
Create Date: 2026-12-24

"""
from alembic import op
import sqlalchemy as sa


revision = '011'
down_revision = '010'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'rejected_pairs',
        sa.Column('sock1_id', sa.Integer(), sa.ForeignKey('socks.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('sock2_id', sa.Integer(), sa.ForeignKey('socks.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
    )
    op.create_index('ix_rejected_pairs_user_id', 'rejected_pairs', ['user_id'])


def downgrade():
    op.drop_table('rejected_pairs')
