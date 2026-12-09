"""Add ingestion_failures dead-letter table (v1.0.31)

Revision ID: c7d8e9f0a1b2
Revises: bac6462afbcb
Create Date: 2026-12-09 06:20:00.000000

Why: fetch/parse failures were print()-swallowed in worker/tasks.py, so a
feed could die with no UI trace ("silent feed rot"). This table is the
append-only dead-letter log; rows are marked resolved_at when the same
source later fetches successfully. Matches models.IngestionFailure exactly.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c7d8e9f0a1b2'
down_revision: Union[str, Sequence[str], None] = 'bac6462afbcb'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'ingestion_failures',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('source_label', sa.String(), nullable=True),
        sa.Column('source_url', sa.String(), nullable=True),
        sa.Column('error_class', sa.String(), nullable=True),
        sa.Column('http_status', sa.Integer(), nullable=True),
        sa.Column('message', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('resolved_at', sa.DateTime(), nullable=True),
        sa.PrimaryKeyConstraint('id'),
    )
    # Query patterns: UI filters open rows by resolved_at and orders by
    # created_at desc; grouping is by source_label and error_class.
    op.create_index('ix_ingestion_failures_source_label', 'ingestion_failures', ['source_label'])
    op.create_index('ix_ingestion_failures_error_class', 'ingestion_failures', ['error_class'])
    op.create_index('ix_ingestion_failures_created_at', 'ingestion_failures', ['created_at'])


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index('ix_ingestion_failures_created_at', table_name='ingestion_failures')
    op.drop_index('ix_ingestion_failures_error_class', table_name='ingestion_failures')
    op.drop_index('ix_ingestion_failures_source_label', table_name='ingestion_failures')
    op.drop_table('ingestion_failures')
