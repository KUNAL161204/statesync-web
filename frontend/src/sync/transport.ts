import { getApiBaseUrl, getWsBaseUrl, type DeviceIdentity } from './device';
import type {
  DevicePresence,
  ExportJobState,
  HistoryResponse,
  OperationalState,
  OperationIn,
  OpResult,
  RemoteOpBroadcast,
  ResumeResponse,
  Role,
  SyncPushResponse,
} from '../types/state';

export type ServerWsEvent =
  | { type: 'PONG' }
  | { type: 'PRESENCE_UPDATE'; devices: DevicePresence[] }
  | {
      type: 'OP_ACK';
      current_seq: number;
      current_role: Role;
      resume_summary: string;
      results: OpResult[];
    }
  | {
      type: 'OPS_BROADCAST';
      current_seq: number;
      resume_summary: string;
      ops: RemoteOpBroadcast[];
    }
  | { type: 'JOB_PROGRESS'; job: ExportJobState; resume_summary: string }
  | { type: 'ROLE_CHANGED'; user_id: string; role: Role; updated_at: string }
  | { type: 'WORKSPACE_RESET'; snapshot: OperationalState; resume_summary: string };

export interface TransportCallbacks {
  onConnectionChange: (connected: boolean) => void;
  onWsEvent: (event: ServerWsEvent) => void;
  onTabBroadcast: (op: OperationIn) => void;
}

export class StateSyncTransport {
  private readonly identity: DeviceIdentity;
  private readonly callbacks: TransportCallbacks;
  private token: string | null = null;
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private reconnectAttempt = 0;
  private intentionallyClosed = false;
  private channel: BroadcastChannel | null = null;

  constructor(identity: DeviceIdentity, callbacks: TransportCallbacks) {
    this.identity = identity;
    this.callbacks = callbacks;

    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(`statesync_tab_${identity.dbName}`);
      this.channel.onmessage = (event: MessageEvent<{ op?: OperationIn }>) => {
        if (event.data?.op) {
          this.callbacks.onTabBroadcast(event.data.op);
        }
      };
    }
  }

  public getToken(): string | null {
    return this.token;
  }

  public broadcastToSiblingTabs(op: OperationIn): void {
    this.channel?.postMessage({ op });
  }

  public async ensureSessionToken(): Promise<{ token: string; role: Role }> {
    const res = await fetch(`${getApiBaseUrl()}/api/auth/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: this.identity.userId,
        device_id: this.identity.deviceId,
        device_label: this.identity.deviceLabel,
      }),
    });
    if (!res.ok) {
      throw new Error(`Session auth failed (${res.status})`);
    }
    const data = (await res.json()) as { access_token: string; role: Role };
    this.token = data.access_token;
    return { token: data.access_token, role: data.role };
  }

  public async fetchResumeContext(): Promise<ResumeResponse> {
    if (!this.token) {
      await this.ensureSessionToken();
    }
    const res = await fetch(
      `${getApiBaseUrl()}/api/workspaces/${this.identity.workspaceId}/resume`,
      {
        headers: {
          Authorization: `Bearer ${this.token}`,
        },
      }
    );
    if (!res.ok) {
      throw new Error(`Resume fetch failed (${res.status})`);
    }
    return (await res.json()) as ResumeResponse;
  }

  public async fetchOperationHistory(): Promise<HistoryResponse> {
    if (!this.token) {
      await this.ensureSessionToken();
    }
    const res = await fetch(
      `${getApiBaseUrl()}/api/workspaces/${this.identity.workspaceId}/history`,
      {
        headers: {
          Authorization: `Bearer ${this.token}`,
        },
      }
    );
    if (!res.ok) {
      throw new Error(`History fetch failed (${res.status})`);
    }
    return (await res.json()) as HistoryResponse;
  }

  public async startExportJob(payload: {
    reportTitle: string;
    format: string;
    recipientEmail: string;
  }): Promise<ExportJobState> {
    if (!this.token) {
      await this.ensureSessionToken();
    }
    const res = await fetch(
      `${getApiBaseUrl()}/api/workspaces/${this.identity.workspaceId}/jobs/export`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.token}`,
        },
        body: JSON.stringify({
          report_title: payload.reportTitle,
          format: payload.format,
          recipient_email: payload.recipientEmail,
          device_id: this.identity.deviceId,
          device_label: this.identity.deviceLabel,
        }),
      }
    );
    if (!res.ok) {
      throw new Error(`Export job start failed (${res.status})`);
    }
    return (await res.json()) as ExportJobState;
  }

  public async pushOpsHttp(ops: OperationIn[]): Promise<SyncPushResponse> {
    if (!this.token) {
      await this.ensureSessionToken();
    }
    const res = await fetch(
      `${getApiBaseUrl()}/api/workspaces/${this.identity.workspaceId}/sync/push`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.token}`,
        },
        body: JSON.stringify({ ops }),
      }
    );
    if (!res.ok) {
      throw new Error(`HTTP push failed (${res.status})`);
    }
    return (await res.json()) as SyncPushResponse;
  }

  public sendBeaconFlush(ops: OperationIn[]): boolean {
    if (ops.length === 0 || !this.token || typeof navigator.sendBeacon !== 'function') {
      return false;
    }
    const url = `${getApiBaseUrl()}/api/workspaces/${this.identity.workspaceId}/sync/push?token=${encodeURIComponent(this.token)}`;
    const blob = new Blob([JSON.stringify({ ops })], { type: 'application/json' });
    return navigator.sendBeacon(url, blob);
  }

  public async updateRoleDemo(role: Role): Promise<void> {
    const res = await fetch(
      `${getApiBaseUrl()}/api/workspaces/${this.identity.workspaceId}/admin/role`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: this.identity.userId, role }),
      }
    );
    if (!res.ok) {
      throw new Error(`Role update failed (${res.status})`);
    }
  }

  public async resetWorkspaceDemo(): Promise<void> {
    const res = await fetch(
      `${getApiBaseUrl()}/api/workspaces/${this.identity.workspaceId}/reset`,
      { method: 'POST' }
    );
    if (!res.ok) {
      throw new Error(`Workspace reset failed (${res.status})`);
    }
  }

  public connectWebSocket(): void {
    if (!this.token) return;
    this.intentionallyClosed = false;

    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const url = `${getWsBaseUrl()}/ws/workspaces/${this.identity.workspaceId}?token=${encodeURIComponent(this.token)}`;
    const socket = new WebSocket(url);
    this.ws = socket;

    socket.onopen = () => {
      this.reconnectAttempt = 0;
      this.callbacks.onConnectionChange(true);
      this.startHeartbeat();
    };

    socket.onmessage = (event: MessageEvent<string>) => {
      try {
        const parsed = JSON.parse(event.data) as ServerWsEvent;
        this.callbacks.onWsEvent(parsed);
      } catch {
        // Ignore malformed frames
      }
    };

    socket.onclose = () => {
      this.stopHeartbeat();
      this.callbacks.onConnectionChange(false);
      if (!this.intentionallyClosed) {
        this.scheduleReconnect();
      }
    };

    socket.onerror = () => {
      socket.close();
    };
  }

  public disconnectWebSocket(): void {
    this.intentionallyClosed = true;
    this.stopHeartbeat();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.callbacks.onConnectionChange(false);
  }

  public sendOpsOverWs(ops: OperationIn[]): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || ops.length === 0) {
      return false;
    }
    this.ws.send(JSON.stringify({ type: 'OP_PUSH', ops }));
    return true;
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'PING' }));
      }
    }, 15000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return;
    const delayMs = Math.min(1000 * 2 ** this.reconnectAttempt, 8000);
    this.reconnectAttempt += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.intentionallyClosed && navigator.onLine) {
        this.connectWebSocket();
      }
    }, delayMs);
  }
}