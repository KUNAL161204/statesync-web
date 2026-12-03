import copy
from datetime import datetime, timezone
from typing import Any
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_live_role
from app.hlc import compare_hlc
from app.models import SessionCheckpoint, StateOperation, Workspace, WorkspaceMember
from app.schemas import ConflictDetail, OpResult, OperationIn

STAGE_NAMES = {
    1: "Data Source",
    2: "Dashboard Layout",
    3: "KPI Formulas",
    4: "Review & Publish",
}


def build_default_operational_state() -> dict[str, Any]:
    return {
        "navigation": {
            "activeModule": "dashboard",
            "activeRoute": "/builder",
            "activeTab": "canvas",
            "breadcrumbs": ["Q4 Revenue Operations", "Executive KPI Studio"],
        },
        "workflow": {
            "currentStage": 2,
            "completedStages": [1],
            "stageStatus": "in_progress",
        },
        "widgets": {
            "w1": {
                "id": "w1",
                "title": "Net Revenue (MTD)",
                "type": "kpi",
                "x": 0,
                "y": 0,
                "w": 4,
                "h": 2,
                "metricField": "net_revenue",
                "value": "$1,482,900",
                "delta": "+14.2%",
                "isDirty": False,
                "deleted": False,
            },
            "w2": {
                "id": "w2",
                "title": "Checkout Conversion Rate",
                "type": "line_chart",
                "x": 4,
                "y": 0,
                "w": 4,
                "h": 2,
                "metricField": "conversion_rate",
                "value": "4.86%",
                "delta": "+0.7%",
                "isDirty": False,
                "deleted": False,
            },
            "w3": {
                "id": "w3",
                "title": "Enterprise Churn Risk",
                "type": "bar_chart",
                "x": 8,
                "y": 0,
                "w": 4,
                "h": 2,
                "metricField": "churn_risk",
                "value": "1.92%",
                "delta": "-0.3%",
                "isDirty": False,
                "deleted": False,
            },
        },
        "calculations": {
            "activeFilters": {
                "region": "ALL",
                "dateRange": "LAST_30_DAYS",
                "minAmount": 500,
            },
            "draftFormula": "SUM(revenue) * 0.85 - refunds",
            "computedPreview": 1241215.0,
            "formulaError": None,
        },
        "uiContext": {
            "selectedWidgetId": "w1",
            "inspectorDrawerOpen": True,
            "inspectorTab": "formula",
            "canvasScroll": {
                "x": 0,
                "y": 0,
                "zoom": 1,
                "scrollRatio": 0,
                "anchorId": "w1",
            },
            "theme": "light",
        },
        "pendingActions": {
            "activeModal": None,
            "modalStep": 1,
            "draftPayload": {
                "reportTitle": "",
                "format": "PDF",
                "recipientEmail": "",
                "includeAuditTrail": True,
            },
            "exportJob": None,
        },
        "incidentReview": {
            "incidentId": "INC-2026-408",
            "title": "EU Payment Gateway Webhook Latency Spike",
            "severity": "SEV-2",
            "status": "investigating",
            "rootCauseDraft": "Connection pool saturation on primary PostgreSQL read replica during flash sale burst.",
            "mitigationNotes": "Increased pool max_connections to 250 and enabled circuit-breaker fallback.",
            "checklist": {
                "customerImpactVerified": True,
                "rollbackTested": False,
                "postmortemSignedOff": False,
            },
        },
        "permissions": {
            "roleAtLastEdit": "editor",
            "canEditLayout": True,
            "canPublish": False,
            "permissionDriftDetected": False,
        },
    }


def apply_field_patch(state: dict[str, Any], field_path: str, new_value: Any) -> dict[str, Any]:
    updated = copy.deepcopy(state)
    parts = field_path.split(".")
    cursor: dict[str, Any] = updated
    for key in parts[:-1]:
        if key not in cursor or not isinstance(cursor[key], dict):
            cursor[key] = {}
        cursor = cursor[key]
    leaf = parts[-1]
    if new_value == "__DELETE__":
        cursor.pop(leaf, None)
    else:
        cursor[leaf] = copy.deepcopy(new_value)
    return updated


def generate_resume_summary(state: dict[str, Any], device_label: str) -> str:
    nav = state.get("navigation", {})
    active_module = nav.get("activeModule", "dashboard")

    if active_module == "incident":
        inc = state.get("incidentReview", {})
        inc_id = inc.get("incidentId", "INC-2026-408")
        sev = inc.get("severity", "SEV-2")
        status = inc.get("status", "investigating")
        return (
            f"Last active on {device_label}: Incident Review ({inc_id} · {sev}) · "
            f"Status '{status}' · Unsaved root-cause analysis preserved"
        )

    workflow = state.get("workflow", {})
    stage_num = workflow.get("currentStage", 1)
    stage_label = STAGE_NAMES.get(stage_num, f"Stage {stage_num}")

    widgets = state.get("widgets", {})
    dirty_count = sum(
        1
        for w in widgets.values()
        if isinstance(w, dict) and not w.get("deleted") and w.get("isDirty")
    )

    ui_ctx = state.get("uiContext", {})
    selected_id = ui_ctx.get("selectedWidgetId")
    selected_title = None
    if selected_id and selected_id in widgets and not widgets[selected_id].get("deleted"):
        selected_title = widgets[selected_id].get("title")

    calc = state.get("calculations", {})
    formula = (calc.get("draftFormula") or "").strip()

    pending = state.get("pendingActions", {})
    active_modal = pending.get("activeModal")
    modal_step = pending.get("modalStep", 1)
    export_job = pending.get("exportJob")

    segments = [f"Last active on {device_label}: Stage {stage_num} ({stage_label})"]
    if selected_title:
        segments.append(f"Selected '{selected_title}'")
    if formula:
        segments.append(f"Draft formula '{formula}'")
    if dirty_count > 0:
        plural = "edit" if dirty_count == 1 else "edits"
        segments.append(f"{dirty_count} unsaved widget {plural}")
    if active_modal:
        segments.append(f"Unfinished modal: {active_modal} (Step {modal_step}/3)")
    if isinstance(export_job, dict) and export_job.get("status") == "running":
        segments.append(f"Export job in progress ({export_job.get('progress', 0)}%)")

    return " · ".join(segments)


async def ensure_demo_workspace(
    db: AsyncSession,
    workspace_id: str = "demo-workspace-01",
    user_id: str = "demo-user",
) -> Workspace:
    ws = await db.get(Workspace, workspace_id)
    if ws:
        return ws

    initial_state = build_default_operational_state()
    ws = Workspace(
        id=workspace_id,
        name="Q4 Revenue Operations Studio",
        current_seq=0,
        canonical_state=initial_state,
        field_clocks={},
    )
    db.add(ws)

    member = WorkspaceMember(
        workspace_id=workspace_id,
        user_id=user_id,
        role="editor",
    )
    db.add(member)

    checkpoint = SessionCheckpoint(
        workspace_id=workspace_id,
        user_id=user_id,
        last_device_id="seed",
        last_device_label="Initial Workspace Seed",
        last_seq=0,
        snapshot_json=initial_state,
        resume_summary=generate_resume_summary(initial_state, "Initial Workspace Seed"),
    )
    db.add(checkpoint)
    await db.commit()
    await db.refresh(ws)
    return ws


async def process_operation_batch(
    db: AsyncSession,
    workspace_id: str,
    user_id: str,
    ops: list[OperationIn],
) -> tuple[Workspace, str, list[OpResult], list[dict[str, Any]], str]:
    ws = await ensure_demo_workspace(db, workspace_id, user_id)
    live_role = await get_live_role(db, workspace_id, user_id)

    results: list[OpResult] = []
    broadcast_ops: list[dict[str, Any]] = []

    current_state = copy.deepcopy(ws.canonical_state)
    current_clocks = dict(ws.field_clocks or {})
    last_device_id = "unknown"
    last_device_label = "Unknown Device"

    for op in ops:
        # 1. Idempotency Check
        existing_stmt = select(StateOperation).where(StateOperation.op_id == op.op_id)
        existing = (await db.execute(existing_stmt)).scalar_one_or_none()
        if existing:
            results.append(
                OpResult(
                    op_id=op.op_id,
                    field_path=op.field_path,
                    status="ACK",
                    server_seq=existing.seq,
                    applied_hlc=existing.new_hlc,
                    current_role=live_role,  # type: ignore[arg-type]
                )
            )
            continue

        # 2. Live RBAC / Permission Drift Enforcement
        if op.op_category in ("domain", "pending_action") and live_role == "viewer":
            results.append(
                OpResult(
                    op_id=op.op_id,
                    field_path=op.field_path,
                    status="PERMISSION_DENIED",
                    reason=(
                        "Permission drift detected: your workspace role is now 'viewer'. "
                        "Your unsaved work is preserved in Local Recovery Sandbox."
                    ),
                    current_role="viewer",
                )
            )
            continue

        # 3. Edit-vs-Delete Tombstone Guard (prevents ghost widget resurrection)
        path_parts = op.field_path.split(".")
        if (
            len(path_parts) >= 3
            and path_parts[0] == "widgets"
            and path_parts[2] != "deleted"
        ):
            wid = path_parts[1]
            existing_widget = current_state.get("widgets", {}).get(wid)
            is_tombstoned = (
                existing_widget is None
                or (isinstance(existing_widget, dict) and existing_widget.get("deleted") is True)
            )
            if is_tombstoned and not op.force_overwrite:
                del_stmt = (
                    select(StateOperation)
                    .where(
                        StateOperation.workspace_id == workspace_id,
                        StateOperation.field_path == f"widgets.{wid}.deleted",
                    )
                    .order_by(desc(StateOperation.seq))
                    .limit(1)
                )
                del_op = (await db.execute(del_stmt)).scalar_one_or_none()
                remote_hlc = del_op.new_hlc if del_op else op.new_hlc
                remote_dev = del_op.device_label if del_op else "Another Device"
                remote_ts = (
                    del_op.created_at.isoformat()
                    if del_op
                    else datetime.now(timezone.utc).isoformat()
                )
                results.append(
                    OpResult(
                        op_id=op.op_id,
                        field_path=op.field_path,
                        status="CONFLICT",
                        server_seq=ws.current_seq,
                        applied_hlc=remote_hlc,
                        current_role=live_role,  # type: ignore[arg-type]
                        conflict=ConflictDetail(
                            op_id=op.op_id,
                            field_path=op.field_path,
                            base_value=op.old_value,
                            local_value=op.new_value,
                            remote_value="__TOMBSTONED__",
                            remote_hlc=remote_hlc,
                            remote_device=remote_dev,
                            remote_updated_at=remote_ts,
                        ),
                    )
                )
                continue
            if is_tombstoned and op.force_overwrite and isinstance(existing_widget, dict):
                existing_widget["deleted"] = False

        # 4. Fetch latest committed op for this exact field_path
        latest_stmt = (
            select(StateOperation)
            .where(
                StateOperation.workspace_id == workspace_id,
                StateOperation.field_path == op.field_path,
            )
            .order_by(desc(StateOperation.seq))
            .limit(1)
        )
        latest_op = (await db.execute(latest_stmt)).scalar_one_or_none()

        # 5. Plane B (UI Micro-State) uses deterministic HLC Last-Write-Wins
        if op.op_category == "ui_context":
            if latest_op and compare_hlc(op.new_hlc, latest_op.new_hlc) < 0:
                results.append(
                    OpResult(
                        op_id=op.op_id,
                        field_path=op.field_path,
                        status="LWW_IGNORED",
                        server_seq=ws.current_seq,
                        applied_hlc=latest_op.new_hlc,
                        current_role=live_role,  # type: ignore[arg-type]
                    )
                )
                continue
        else:
            # 6. Plane A (Domain & Pending Actions) uses Strict Causal Conflict Detection
            is_concurrent_conflict = (
                latest_op is not None
                and not op.force_overwrite
                and latest_op.device_id != op.device_id
                and op.base_hlc != latest_op.new_hlc
                and latest_op.new_value != op.new_value
            )
            if is_concurrent_conflict and latest_op is not None:
                results.append(
                    OpResult(
                        op_id=op.op_id,
                        field_path=op.field_path,
                        status="CONFLICT",
                        server_seq=ws.current_seq,
                        applied_hlc=latest_op.new_hlc,
                        current_role=live_role,  # type: ignore[arg-type]
                        conflict=ConflictDetail(
                            op_id=op.op_id,
                            field_path=op.field_path,
                            base_value=op.old_value,
                            local_value=op.new_value,
                            remote_value=latest_op.new_value,
                            remote_hlc=latest_op.new_hlc,
                            remote_device=latest_op.device_label,
                            remote_updated_at=latest_op.created_at.isoformat(),
                        ),
                    )
                )
                continue

        # 7. Commit Op: append to log, patch canonical state, update field clock
        ws.current_seq += 1
        committed = StateOperation(
            seq=ws.current_seq,
            op_id=op.op_id,
            workspace_id=workspace_id,
            user_id=user_id,
            device_id=op.device_id,
            device_label=op.device_label,
            field_path=op.field_path,
            base_hlc=op.base_hlc,
            new_hlc=op.new_hlc,
            old_value=op.old_value,
            new_value=op.new_value,
            op_category=op.op_category,
        )
        db.add(committed)

        current_state = apply_field_patch(current_state, op.field_path, op.new_value)
        current_clocks[op.field_path] = op.new_hlc
        last_device_id = op.device_id
        last_device_label = op.device_label

        results.append(
            OpResult(
                op_id=op.op_id,
                field_path=op.field_path,
                status="ACK",
                server_seq=ws.current_seq,
                applied_hlc=op.new_hlc,
                current_role=live_role,  # type: ignore[arg-type]
            )
        )
        broadcast_ops.append(
            {
                "seq": ws.current_seq,
                "op_id": op.op_id,
                "device_id": op.device_id,
                "device_label": op.device_label,
                "field_path": op.field_path,
                "new_hlc": op.new_hlc,
                "new_value": op.new_value,
                "op_category": op.op_category,
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
        )

    ws.canonical_state = current_state
    ws.field_clocks = current_clocks

    # 8. Update compacted recovery checkpoint + semantic Resume Narrative
    checkpoint_stmt = select(SessionCheckpoint).where(
        SessionCheckpoint.workspace_id == workspace_id,
        SessionCheckpoint.user_id == user_id,
    )
    checkpoint = (await db.execute(checkpoint_stmt)).scalar_one_or_none()
    summary = generate_resume_summary(
        current_state,
        last_device_label
        if broadcast_ops
        else (checkpoint.last_device_label if checkpoint else "Session"),
    )

    if broadcast_ops:
        if checkpoint:
            checkpoint.last_device_id = last_device_id
            checkpoint.last_device_label = last_device_label
            checkpoint.last_seq = ws.current_seq
            checkpoint.snapshot_json = current_state
            checkpoint.resume_summary = summary
        else:
            db.add(
                SessionCheckpoint(
                    workspace_id=workspace_id,
                    user_id=user_id,
                    last_device_id=last_device_id,
                    last_device_label=last_device_label,
                    last_seq=ws.current_seq,
                    snapshot_json=current_state,
                    resume_summary=summary,
                )
            )

    await db.commit()
    return ws, live_role, results, broadcast_ops, summary