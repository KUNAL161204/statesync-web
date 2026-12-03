import asyncio
import copy
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from fastapi import Depends, FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import asc, delete, desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import create_access_token, decode_token, get_current_user, get_live_role
from app.database import AsyncSessionLocal, Base, engine, get_db
from app.models import SessionCheckpoint, StateOperation, Workspace, WorkspaceMember
from app.schemas import (
    OperationIn,
    ResumeResponse,
    RoleUpdateRequest,
    SyncPushRequest,
    SyncPushResponse,
    TokenRequest,
    TokenResponse,
)
from app.sync_engine import (
    build_default_operational_state,
    ensure_demo_workspace,
    generate_resume_summary,
    process_operation_batch,
)
from app.ws_manager import ws_manager


class ExportJobRequest(BaseModel):
    report_title: str = "Q4 Executive KPI Report"
    format: str = "PDF"
    recipient_email: str = "cfo@company.com"
    device_id: str = "unknown"
    device_label: str = "Browser"


async def _persist_job_state(workspace_id: str, user_id: str, job: dict) -> None:
    async with AsyncSessionLocal() as db:
        ws = await ensure_demo_workspace(db, workspace_id, user_id)
        updated = copy.deepcopy(ws.canonical_state)
        updated.setdefault("pendingActions", {})["exportJob"] = copy.deepcopy(job)
        ws.canonical_state = updated

        cp_stmt = select(SessionCheckpoint).where(
            SessionCheckpoint.workspace_id == workspace_id,
            SessionCheckpoint.user_id == user_id,
        )
        cp = (await db.execute(cp_stmt)).scalar_one_or_none()
        summary = generate_resume_summary(
            updated, job.get("startedBy") or (cp.last_device_label if cp else "Session")
        )
        if cp:
            cp.snapshot_json = updated
            cp.resume_summary = summary
        await db.commit()

    await ws_manager.broadcast(
        workspace_id,
        {
            "type": "JOB_PROGRESS",
            "job": job,
            "resume_summary": summary,
        },
    )


async def _advance_export_job(workspace_id: str, user_id: str, job: dict) -> None:
    stages = [
        (45, "Signing SHA-256 HLC audit trail..."),
        (78, "Packaging cross-device snapshot artifact..."),
        (100, "Export package ready for download"),
    ]
    current_job = copy.deepcopy(job)
    for progress, label in stages:
        await asyncio.sleep(1.8)
        current_job["progress"] = progress
        current_job["stageLabel"] = label
        if progress == 100:
            current_job["status"] = "completed"
            current_job["completedAt"] = datetime.now(timezone.utc).isoformat()
        await _persist_job_state(workspace_id, user_id, current_job)


@asynccontextmanager
async def lifespan(_: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with AsyncSessionLocal() as db:
        await ensure_demo_workspace(db)
    yield


app = FastAPI(
    title="StateSync Web Engine",
    version="1.1.0",
    description="Local-First Cross-Device Operational State Reconstruction Platform",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health():
    return {"status": "ok", "service": "statesync-engine"}


@app.post("/api/auth/session", response_model=TokenResponse)
async def create_session(req: TokenRequest, db: AsyncSession = Depends(get_db)):
    await ensure_demo_workspace(db, "demo-workspace-01", req.user_id)
    role = await get_live_role(db, "demo-workspace-01", req.user_id)
    token = create_access_token(req.user_id, req.device_id, req.device_label)
    return TokenResponse(access_token=token, user_id=req.user_id, role=role)  # type: ignore[arg-type]


@app.get("/api/workspaces/{workspace_id}/resume", response_model=ResumeResponse)
async def get_resume_context(
    workspace_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user_id = user["sub"]
    ws = await ensure_demo_workspace(db, workspace_id, user_id)
    role = await get_live_role(db, workspace_id, user_id)

    cp_stmt = select(SessionCheckpoint).where(
        SessionCheckpoint.workspace_id == workspace_id,
        SessionCheckpoint.user_id == user_id,
    )
    cp = (await db.execute(cp_stmt)).scalar_one_or_none()

    ops_stmt = (
        select(StateOperation)
        .where(StateOperation.workspace_id == workspace_id)
        .order_by(desc(StateOperation.seq))
        .limit(25)
    )
    recent_rows = (await db.execute(ops_stmt)).scalars().all()

    last_device_id = cp.last_device_id if cp else "seed"
    last_device_label = cp.last_device_label if cp else "Initial Workspace"
    last_updated = (cp.updated_at if cp else ws.updated_at).isoformat()
    summary = (
        cp.resume_summary
        if cp
        else generate_resume_summary(ws.canonical_state, last_device_label)
    )

    return ResumeResponse(
        workspace_id=ws.id,
        workspace_name=ws.name,
        current_seq=ws.current_seq,
        current_role=role,  # type: ignore[arg-type]
        last_device_id=last_device_id,
        last_device_label=last_device_label,
        last_updated_at=last_updated,
        resume_summary=summary,
        snapshot=ws.canonical_state,
        field_clocks=ws.field_clocks or {},
        active_devices=ws_manager.list_devices(workspace_id),  # type: ignore[arg-type]
        recent_ops=[
            {
                "seq": r.seq,
                "op_id": r.op_id,
                "device_id": r.device_id,
                "device_label": r.device_label,
                "field_path": r.field_path,
                "new_hlc": r.new_hlc,
                "new_value": r.new_value,
                "op_category": r.op_category,
                "created_at": r.created_at.isoformat(),
            }
            for r in recent_rows
        ],
    )


@app.get("/api/workspaces/{workspace_id}/history")
async def get_operation_history(
    workspace_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    ws = await ensure_demo_workspace(db, workspace_id, user["sub"])
    ops_stmt = (
        select(StateOperation)
        .where(StateOperation.workspace_id == workspace_id)
        .order_by(asc(StateOperation.seq))
        .limit(500)
    )
    rows = (await db.execute(ops_stmt)).scalars().all()
    return {
        "workspace_id": ws.id,
        "current_seq": ws.current_seq,
        "initial_state": build_default_operational_state(),
        "ops": [
            {
                "seq": r.seq,
                "op_id": r.op_id,
                "device_id": r.device_id,
                "device_label": r.device_label,
                "field_path": r.field_path,
                "new_hlc": r.new_hlc,
                "new_value": r.new_value,
                "op_category": r.op_category,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ],
    }


@app.post("/api/workspaces/{workspace_id}/jobs/export")
async def start_resumable_export_job(
    workspace_id: str,
    req: ExportJobRequest,
    user: dict = Depends(get_current_user),
):
    user_id = user["sub"]
    job = {
        "jobId": f"job-{uuid.uuid4().hex[:8]}",
        "reportTitle": req.report_title.strip() or "Q4 Executive KPI Report",
        "format": req.format or "PDF",
        "recipientEmail": req.recipient_email.strip() or "cfo@company.com",
        "status": "running",
        "progress": 15,
        "stageLabel": "Querying warehouse metrics...",
        "startedBy": req.device_label,
        "startedAt": datetime.now(timezone.utc).isoformat(),
        "completedAt": None,
    }
    await _persist_job_state(workspace_id, user_id, job)
    asyncio.create_task(_advance_export_job(workspace_id, user_id, job))
    return job


@app.post("/api/workspaces/{workspace_id}/sync/push", response_model=SyncPushResponse)
async def push_operations(
    workspace_id: str,
    payload: SyncPushRequest,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user_id = user["sub"]
    ws, live_role, results, broadcast_ops, summary = await process_operation_batch(
        db, workspace_id, user_id, payload.ops
    )

    if broadcast_ops:
        source_device = payload.ops[0].device_id if payload.ops else None
        await ws_manager.broadcast(
            workspace_id,
            {
                "type": "OPS_BROADCAST",
                "current_seq": ws.current_seq,
                "resume_summary": summary,
                "ops": broadcast_ops,
            },
            exclude_device_id=source_device,
        )

    return SyncPushResponse(
        current_seq=ws.current_seq,
        current_role=live_role,  # type: ignore[arg-type]
        results=results,
        resume_summary=summary,
    )


@app.post("/api/workspaces/{workspace_id}/admin/role")
async def update_member_role(
    workspace_id: str,
    req: RoleUpdateRequest,
    db: AsyncSession = Depends(get_db),
):
    await ensure_demo_workspace(db, workspace_id, req.user_id)
    stmt = select(WorkspaceMember).where(
        WorkspaceMember.workspace_id == workspace_id,
        WorkspaceMember.user_id == req.user_id,
    )
    member = (await db.execute(stmt)).scalar_one_or_none()
    if member:
        member.role = req.role
    else:
        db.add(WorkspaceMember(workspace_id=workspace_id, user_id=req.user_id, role=req.role))
    await db.commit()

    await ws_manager.broadcast(
        workspace_id,
        {
            "type": "ROLE_CHANGED",
            "user_id": req.user_id,
            "role": req.role,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        },
    )
    return {"workspace_id": workspace_id, "user_id": req.user_id, "role": req.role}


@app.post("/api/workspaces/{workspace_id}/reset")
async def reset_demo_workspace(
    workspace_id: str,
    db: AsyncSession = Depends(get_db),
):
    await db.execute(delete(StateOperation).where(StateOperation.workspace_id == workspace_id))
    ws = await ensure_demo_workspace(db, workspace_id, "demo-user")
    fresh_state = build_default_operational_state()
    ws.current_seq = 0
    ws.canonical_state = fresh_state
    ws.field_clocks = {}

    stmt = select(WorkspaceMember).where(
        WorkspaceMember.workspace_id == workspace_id,
        WorkspaceMember.user_id == "demo-user",
    )
    member = (await db.execute(stmt)).scalar_one_or_none()
    if member:
        member.role = "editor"

    cp_stmt = select(SessionCheckpoint).where(
        SessionCheckpoint.workspace_id == workspace_id,
        SessionCheckpoint.user_id == "demo-user",
    )
    cp = (await db.execute(cp_stmt)).scalar_one_or_none()
    summary = generate_resume_summary(fresh_state, "Demo Reset")
    if cp:
        cp.last_device_id = "seed"
        cp.last_device_label = "Demo Reset"
        cp.last_seq = 0
        cp.snapshot_json = fresh_state
        cp.resume_summary = summary

    await db.commit()
    await ws_manager.broadcast(
        workspace_id,
        {"type": "WORKSPACE_RESET", "snapshot": fresh_state, "resume_summary": summary},
    )
    return {"status": "reset_complete", "workspace_id": workspace_id}


@app.websocket("/ws/workspaces/{workspace_id}")
async def workspace_websocket(
    websocket: WebSocket,
    workspace_id: str,
    token: str,
):
    try:
        claims = decode_token(token)
    except Exception:
        await websocket.close(code=4001)
        return

    user_id = claims["sub"]
    device_id = claims["device_id"]
    device_label = claims["device_label"]

    await ws_manager.connect(workspace_id, websocket, user_id, device_id, device_label)

    try:
        while True:
            msg = await websocket.receive_json()
            msg_type = msg.get("type")

            if msg_type == "PING":
                await websocket.send_json({"type": "PONG"})
                continue

            if msg_type == "OP_PUSH":
                raw_ops = msg.get("ops", [])
                parsed_ops = [OperationIn(**item) for item in raw_ops]
                async with AsyncSessionLocal() as db:
                    ws, live_role, results, broadcast_ops, summary = await process_operation_batch(
                        db, workspace_id, user_id, parsed_ops
                    )

                await websocket.send_json(
                    {
                        "type": "OP_ACK",
                        "current_seq": ws.current_seq,
                        "current_role": live_role,
                        "resume_summary": summary,
                        "results": [r.model_dump() for r in results],
                    }
                )

                if broadcast_ops:
                    await ws_manager.broadcast(
                        workspace_id,
                        {
                            "type": "OPS_BROADCAST",
                            "current_seq": ws.current_seq,
                            "resume_summary": summary,
                            "ops": broadcast_ops,
                        },
                        exclude_device_id=device_id,
                    )
    except WebSocketDisconnect:
        await ws_manager.disconnect(workspace_id, device_id)