from sqlalchemy import BigInteger, DateTime, ForeignKey, Index, Integer, JSON, String, Text
from datetime import datetime, timezone
from sqlalchemy import (
    BigInteger,
    DateTime,
    ForeignKey,
    Index,
    JSON,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base

JSONType = JSON().with_variant(JSONB, "postgresql")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Workspace(Base):
    __tablename__ = "workspaces"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    current_seq: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    canonical_state: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    field_clocks: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class WorkspaceMember(Base):
    __tablename__ = "workspace_members"

    workspace_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("workspaces.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    role: Mapped[str] = mapped_column(String(16), nullable=False, default="editor")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class StateOperation(Base):
    __tablename__ = "state_operations"

    id: Mapped[int] = mapped_column(
          BigInteger().with_variant(Integer, "sqlite"),
          primary_key=True,
          autoincrement=True,
     )
    seq: Mapped[int] = mapped_column(BigInteger, nullable=False)
    op_id: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    workspace_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[str] = mapped_column(String(64), nullable=False)
    device_id: Mapped[str] = mapped_column(String(64), nullable=False)
    device_label: Mapped[str] = mapped_column(String(120), nullable=False)
    field_path: Mapped[str] = mapped_column(String(255), nullable=False)
    base_hlc: Mapped[str | None] = mapped_column(String(96), nullable=True)
    new_hlc: Mapped[str] = mapped_column(String(96), nullable=False)
    old_value: Mapped[dict | list | str | int | float | bool | None] = mapped_column(
        JSONType, nullable=True
    )
    new_value: Mapped[dict | list | str | int | float | bool | None] = mapped_column(
        JSONType, nullable=True
    )
    op_category: Mapped[str] = mapped_column(String(24), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )

    __table_args__ = (
        Index("idx_ops_ws_seq", "workspace_id", "seq"),
        Index("idx_ops_ws_field_seq", "workspace_id", "field_path", "seq"),
    )


class SessionCheckpoint(Base):
    __tablename__ = "session_checkpoints"

    workspace_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("workspaces.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    last_device_id: Mapped[str] = mapped_column(String(64), nullable=False)
    last_device_label: Mapped[str] = mapped_column(String(120), nullable=False)
    last_seq: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    snapshot_json: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    resume_summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )