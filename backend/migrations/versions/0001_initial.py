"""Initial schema.

Revision ID: 0001
Revises:
Create Date: 2026-12-29
"""

import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

MAX_AMOUNT = 1_000_000_000


def _timestamp(name: str, nullable: bool = False) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), nullable=nullable)


def _id() -> sa.Column:
    return sa.Column("id", sa.Integer(), primary_key=True)


def _ref(table: str, name: str, target: str, **kwargs) -> sa.Column:
    foreign_key = sa.ForeignKey(f"{target}.id", name=f"fk_{table}_{name}")
    return sa.Column(name, sa.Integer(), foreign_key, nullable=False, **kwargs)


def upgrade() -> None:
    op.create_table(
        "users",
        _id(),
        sa.Column("sub", sa.String(255), nullable=False),
        sa.Column("email", sa.String(320), nullable=False),
        sa.Column("name", sa.String(60), nullable=False),
        _timestamp("created_at"),
        sa.PrimaryKeyConstraint("id", name="pk_users"),
        sa.UniqueConstraint("sub", name="uq_users_sub"),
    )
    op.create_table(
        "groups",
        _id(),
        sa.Column("name", sa.String(60), nullable=False),
        sa.Column("invite_code", sa.String(32), nullable=False),
        _ref("groups", "created_by", "users"),
        _timestamp("created_at"),
        sa.PrimaryKeyConstraint("id", name="pk_groups"),
        sa.UniqueConstraint("invite_code", name="uq_groups_invite_code"),
    )
    op.create_table(
        "memberships",
        _ref("memberships", "group_id", "groups"),
        _ref("memberships", "user_id", "users"),
        _timestamp("joined_at"),
        sa.PrimaryKeyConstraint("group_id", "user_id", name="pk_memberships"),
    )
    op.create_index("ix_memberships_user_id", "memberships", ["user_id"])

    op.create_table(
        "expenses",
        _id(),
        _ref("expenses", "group_id", "groups"),
        sa.Column("description", sa.String(120), nullable=False),
        sa.Column("amount_paise", sa.Integer(), nullable=False),
        _ref("expenses", "paid_by", "users"),
        sa.Column("category", sa.String(16), nullable=False),
        sa.Column("spent_on", sa.Date(), nullable=False),
        sa.Column("split_type", sa.String(8), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("client_request_id", sa.String(36), nullable=False),
        _ref("expenses", "created_by", "users"),
        _timestamp("created_at"),
        _timestamp("updated_at"),
        _timestamp("deleted_at", nullable=True),
        sa.PrimaryKeyConstraint("id", name="pk_expenses"),
        sa.UniqueConstraint(
            "group_id",
            "created_by",
            "client_request_id",
            name="uq_expenses_group_id_created_by_client_request_id",
        ),
        sa.CheckConstraint(
            f"amount_paise > 0 AND amount_paise <= {MAX_AMOUNT}", name="ck_expenses_amount"
        ),
        sa.CheckConstraint(
            "category IN ('food', 'travel', 'rent', 'utilities', 'shopping', 'other')",
            name="ck_expenses_category",
        ),
        sa.CheckConstraint("split_type IN ('equal', 'custom')", name="ck_expenses_split_type"),
    )
    op.create_index(
        "ix_expenses_group_id_spent_on_id", "expenses", ["group_id", "spent_on", "id"]
    )

    op.create_table(
        "expense_shares",
        _ref("expense_shares", "expense_id", "expenses"),
        _ref("expense_shares", "user_id", "users"),
        sa.Column("share_paise", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("expense_id", "user_id", name="pk_expense_shares"),
        sa.CheckConstraint("share_paise >= 0", name="ck_expense_shares_share"),
    )

    op.create_table(
        "settlements",
        _id(),
        _ref("settlements", "group_id", "groups"),
        _ref("settlements", "from_user_id", "users"),
        _ref("settlements", "to_user_id", "users"),
        sa.Column("amount_paise", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(10), nullable=False),
        sa.Column("client_request_id", sa.String(36), nullable=False),
        _ref("settlements", "created_by", "users"),
        _timestamp("created_at"),
        _timestamp("resolved_at", nullable=True),
        sa.PrimaryKeyConstraint("id", name="pk_settlements"),
        sa.UniqueConstraint(
            "group_id",
            "created_by",
            "client_request_id",
            name="uq_settlements_group_id_created_by_client_request_id",
        ),
        sa.CheckConstraint(
            f"amount_paise > 0 AND amount_paise <= {MAX_AMOUNT}", name="ck_settlements_amount"
        ),
        sa.CheckConstraint("from_user_id <> to_user_id", name="ck_settlements_distinct_users"),
        sa.CheckConstraint(
            "status IN ('pending', 'confirmed', 'rejected', 'cancelled')",
            name="ck_settlements_status",
        ),
    )
    # At most one pending settlement per (group, payer, receiver).
    op.create_index(
        "uq_settlements_one_pending",
        "settlements",
        ["group_id", "from_user_id", "to_user_id"],
        unique=True,
        postgresql_where=sa.text("status = 'pending'"),
        sqlite_where=sa.text("status = 'pending'"),
    )
    op.create_index(
        "ix_settlements_group_id_created_at", "settlements", ["group_id", "created_at"]
    )

    op.create_table(
        "activity",
        _id(),
        _ref("activity", "group_id", "groups"),
        _ref("activity", "actor_id", "users"),
        sa.Column("action", sa.String(32), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False),
        _timestamp("created_at"),
        sa.PrimaryKeyConstraint("id", name="pk_activity"),
    )
    op.create_index("ix_activity_group_id_id", "activity", ["group_id", "id"])


def downgrade() -> None:
    for table in (
        "activity",
        "settlements",
        "expense_shares",
        "expenses",
        "memberships",
        "groups",
        "users",
    ):
        op.drop_table(table)
