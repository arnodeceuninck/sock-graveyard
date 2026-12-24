"""Remember which way up a sock goes

Revision ID: 012
Revises: 011
Create Date: 2026-12-24

"""
from alembic import op
import sqlalchemy as sa


revision = '012'
down_revision = '011'
branch_labels = None
depends_on = None


def upgrade():
    # Filled in by the app when it starts
    op.add_column('socks', sa.Column('cutout_angle', sa.Integer(), nullable=True))


def downgrade():
    op.drop_column('socks', 'cutout_angle')
