"""Hash refresh tokens and add token versioning

Revision ID: 010
Revises: 009
Create Date: 2026-12-24

"""
import hashlib

from alembic import op
import sqlalchemy as sa


revision = '010'
down_revision = '009'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('users', sa.Column('token_version', sa.Integer(), nullable=False, server_default='0'))
    op.add_column('refresh_tokens', sa.Column('rotated_at', sa.DateTime(), nullable=True))

    # Existing sessions keep working: only the stored form changes.
    conn = op.get_bind()
    conn.execute(sa.text("DELETE FROM refresh_tokens WHERE expires_at < CURRENT_TIMESTAMP"))
    for row in conn.execute(sa.text("SELECT id, token FROM refresh_tokens")).fetchall():
        conn.execute(
            sa.text("UPDATE refresh_tokens SET token = :t WHERE id = :i"),
            {"t": hashlib.sha256(row.token.encode()).hexdigest(), "i": row.id},
        )


def downgrade():
    # Hashes cannot be reversed, so everyone has to sign in again.
    op.execute("DELETE FROM refresh_tokens")
    op.drop_column('refresh_tokens', 'rotated_at')
    op.drop_column('users', 'token_version')
