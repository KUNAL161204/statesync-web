from typing import Any, Literal
from pydantic import BaseModel, Field

RoleType = Literal["admin", "editor", "viewer"]
OpCategory = Literal["domain", "ui_context", "pending_action"]


class TokenRequest(BaseModel):
    user_id: str = "demo-user"
    device_id: str
    device_label: str = "Browser Device"


class TokenResponse(BaseModel):
    access_token: str
    user_id: str
    role: RoleType


class OperationIn(BaseModel):
    op_id: str
    device_id: str
    device_label: str
    field_path: str
    base_hlc: str | None = None
    new_hlc: str
    old_value: Any = None
    new_value: Any = None
    op_category: OpCategory = "domain"
    force_overwrite: bool = False


class SyncPushRequest(BaseModel):
    ops: list[OperationIn]


class ConflictDetail(BaseModel):
    op_id: str
    field_path: str
    base_value: Any
    local_value: Any
    remote_value: Any
    remote_hlc: str
    remote_device: str
    remote_updated_at: str


class OpResult(BaseModel):
    op_id: str
    field_path: str
    status: Literal["ACK", "CONFLICT", "PERMISSION_DENIED", "LWW_IGNORED"]
    server_seq: int | None = None
    applied_hlc: str | None = None
    conflict: ConflictDetail | None = None
    reason: str | None = None
    current_role: RoleType | None = None


class SyncPushResponse(BaseModel):
    current_seq: int
    current_role: RoleType
    results: list[OpResult]
    resume_summary: str


class DevicePresence(BaseModel):
    device_id: str
    device_label: str
    user_id: str
    connected_at: str


class ResumeResponse(BaseModel):
    workspace_id: str
    workspace_name: str
    current_seq: int
    current_role: RoleType
    last_device_id: str
    last_device_label: str
    last_updated_at: str
    resume_summary: str
    snapshot: dict[str, Any]
    field_clocks: dict[str, str]
    active_devices: list[DevicePresence]
    recent_ops: list[dict[str, Any]] = Field(default_factory=list)


class RoleUpdateRequest(BaseModel):
    user_id: str = "demo-user"
    role: RoleType