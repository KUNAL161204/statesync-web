export type Role = 'admin' | 'editor' | 'viewer';
export type OpCategory = 'domain' | 'ui_context' | 'pending_action';
export type WorkspaceModule = 'dashboard' | 'incident';

export interface WidgetItem {
  id: string;
  title: string;
  type: 'kpi' | 'line_chart' | 'bar_chart' | 'table';
  x: number;
  y: number;
  w: number;
  h: number;
  metricField: string;
  value: string;
  delta: string;
  isDirty: boolean;
  deleted?: boolean;
}

export interface ExportJobState {
  jobId: string;
  reportTitle: string;
  format: string;
  recipientEmail: string;
  status: 'running' | 'completed';
  progress: number;
  stageLabel: string;
  startedBy: string;
  startedAt: string;
  completedAt: string | null;
}

export interface IncidentReviewState {
  incidentId: string;
  title: string;
  severity: 'SEV-1' | 'SEV-2' | 'SEV-3';
  status: 'investigating' | 'mitigated' | 'resolved';
  rootCauseDraft: string;
  mitigationNotes: string;
  checklist: {
    customerImpactVerified: boolean;
    rollbackTested: boolean;
    postmortemSignedOff: boolean;
  };
}

export interface OperationalState {
  navigation: {
    activeModule?: WorkspaceModule;
    activeRoute: '/builder' | '/formulas' | '/preview' | '/publish';
    activeTab: 'canvas' | 'data' | 'alerts';
    breadcrumbs: string[];
  };
  workflow: {
    currentStage: 1 | 2 | 3 | 4;
    completedStages: number[];
    stageStatus: 'idle' | 'in_progress' | 'validation_blocked';
  };
  widgets: Record<string, WidgetItem>;
  calculations: {
    activeFilters: {
      region: string;
      dateRange: string;
      minAmount: number;
    };
    draftFormula: string;
    computedPreview: number | null;
    formulaError: string | null;
  };
  uiContext: {
    selectedWidgetId: string | null;
    inspectorDrawerOpen: boolean;
    inspectorTab: 'style' | 'formula' | 'permissions';
    canvasScroll: {
      x: number;
      y: number;
      zoom: number;
      scrollRatio?: number;
      anchorId?: string | null;
    };
    theme?: 'light' | 'dark';
  };
  pendingActions: {
    activeModal: null | 'ADD_WIDGET' | 'EXPORT_REPORT' | 'SHARE_ACCESS';
    modalStep: number;
    draftPayload: {
      reportTitle: string;
      format: string;
      recipientEmail: string;
      includeAuditTrail: boolean;
    };
    exportJob?: ExportJobState | null;
  };
  incidentReview?: IncidentReviewState;
  permissions: {
    roleAtLastEdit: Role;
    canEditLayout: boolean;
    canPublish: boolean;
    permissionDriftDetected: boolean;
  };
}

export interface OperationIn {
  op_id: string;
  device_id: string;
  device_label: string;
  field_path: string;
  base_hlc: string | null;
  new_hlc: string;
  old_value: unknown;
  new_value: unknown;
  op_category: OpCategory;
  force_overwrite?: boolean;
}

export interface ConflictDetail {
  op_id: string;
  field_path: string;
  base_value: unknown;
  local_value: unknown;
  remote_value: unknown;
  remote_hlc: string;
  remote_device: string;
  remote_updated_at: string;
}

export interface OpResult {
  op_id: string;
  field_path: string;
  status: 'ACK' | 'CONFLICT' | 'PERMISSION_DENIED' | 'LWW_IGNORED';
  server_seq?: number | null;
  applied_hlc?: string | null;
  conflict?: ConflictDetail | null;
  reason?: string | null;
  current_role?: Role | null;
}

export interface DevicePresence {
  device_id: string;
  device_label: string;
  user_id: string;
  connected_at: string;
}

export interface RemoteOpBroadcast {
  seq: number;
  op_id: string;
  device_id: string;
  device_label: string;
  field_path: string;
  new_hlc: string;
  new_value: unknown;
  op_category: OpCategory;
  created_at: string;
}

export interface ResumeResponse {
  workspace_id: string;
  workspace_name: string;
  current_seq: number;
  current_role: Role;
  last_device_id: string;
  last_device_label: string;
  last_updated_at: string;
  resume_summary: string;
  snapshot: OperationalState;
  field_clocks: Record<string, string>;
  active_devices: DevicePresence[];
  recent_ops: RemoteOpBroadcast[];
}

export interface SyncPushResponse {
  current_seq: number;
  current_role: Role;
  results: OpResult[];
  resume_summary: string;
}

export interface HistoryResponse {
  workspace_id: string;
  current_seq: number;
  initial_state: OperationalState;
  ops: RemoteOpBroadcast[];
}

export interface SyncMetrics {
  coldBootMs: number | null;
  checkpointHydrateMs: number | null;
  lastDeltaBytes: number;
  fullSnapshotBytes: number;
  bandwidthSavedPct: number;
  isSevenDayReturn: boolean;
  totalOpsCommitted: number;
  autoMergedCount: number;
  conflictsResolvedCount: number;
  rbacBlocksCount: number;
  tabSyncCount: number;
}

export interface TelemetryEvent {
  id: string;
  timestamp: string;
  direction: 'LOCAL' | 'REMOTE' | 'SYSTEM' | 'CONFLICT' | 'RBAC' | 'TAB_SYNC';
  fieldPath: string;
  hlc: string;
  summary: string;
}