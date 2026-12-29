"""Group owner, and members who have left.

Revision ID: 0002
Revises: 0001
"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("groups", sa.Column("owner_id", sa.Integer(), nullable=True))
    op.execute("UPDATE groups SET owner_id = created_by")
    with op.batch_alter_table("groups") as batch:
        batch.alter_column("owner_id", existing_type=sa.Integer(), nullable=False)
        batch.create_foreign_key("fk_groups_owner_id", "users", ["owner_id"], ["id"])
    op.add_column("memberships", sa.Column("left_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("memberships") as batch:
        batch.drop_column("left_at")
    with op.batch_alter_table("groups") as batch:
        batch.drop_constraint("fk_groups_owner_id", type_="foreignkey")
        batch.drop_column("owner_id")
