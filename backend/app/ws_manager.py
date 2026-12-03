from datetime import datetime, timezone
from dataclasses import dataclass
from fastapi import WebSocket


@dataclass
class ConnectionInfo:
    websocket: WebSocket
    user_id: str
    device_id: str
    device_label: str
    connected_at: str


class WorkspaceConnectionManager:
    def __init__(self) -> None:
        self._rooms: dict[str, list[ConnectionInfo]] = {}

    async def connect(
        self,
        workspace_id: str,
        websocket: WebSocket,
        user_id: str,
        device_id: str,
        device_label: str,
    ) -> ConnectionInfo:
        await websocket.accept()
        info = ConnectionInfo(
            websocket=websocket,
            user_id=user_id,
            device_id=device_id,
            device_label=device_label,
            connected_at=datetime.now(timezone.utc).isoformat(),
        )
        room = self._rooms.setdefault(workspace_id, [])
        # Replace stale socket from the exact same device_id
        room[:] = [c for c in room if c.device_id != device_id]
        room.append(info)
        await self.broadcast_presence(workspace_id)
        return info

    async def disconnect(self, workspace_id: str, device_id: str) -> None:
        room = self._rooms.get(workspace_id, [])
        room[:] = [c for c in room if c.device_id != device_id]
        if not room and workspace_id in self._rooms:
            del self._rooms[workspace_id]
        else:
            await self.broadcast_presence(workspace_id)

    def list_devices(self, workspace_id: str) -> list[dict]:
        return [
            {
                "device_id": c.device_id,
                "device_label": c.device_label,
                "user_id": c.user_id,
                "connected_at": c.connected_at,
            }
            for c in self._rooms.get(workspace_id, [])
        ]

    async def broadcast(
        self,
        workspace_id: str,
        message: dict,
        exclude_device_id: str | None = None,
    ) -> None:
        room = list(self._rooms.get(workspace_id, []))
        dead_devices: list[str] = []
        for conn in room:
            if exclude_device_id and conn.device_id == exclude_device_id:
                continue
            try:
                await conn.websocket.send_json(message)
            except Exception:
                dead_devices.append(conn.device_id)
        for dev_id in dead_devices:
            await self.disconnect(workspace_id, dev_id)

    async def broadcast_presence(self, workspace_id: str) -> None:
        await self.broadcast(
            workspace_id,
            {
                "type": "PRESENCE_UPDATE",
                "devices": self.list_devices(workspace_id),
            },
        )


ws_manager = WorkspaceConnectionManager()