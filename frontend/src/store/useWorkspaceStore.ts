import { create } from 'zustand';
import { generateUUID, getDeviceIdentity, type DeviceIdentity } from '../sync/device';
import { compareHlc, HybridLogicalClock } from '../sync/hlc';
import {
  clearAllLocalData,
  clearOutbox,
  enqueueOutboxOp,
  listConflicts,
  listOutboxOps,
  loadLocalSnapshot,
  removeConflict,
  removeOutboxOps,
  saveConflicts,
  saveLocalSnapshot,
} from '../sync/idb';
import {
  buildDefaultState,
  computeStateHash,
  getByPath,
  recomputeDerivedState,
  setByPath,
} from '../sync/patch';
import { StateSyncTransport, type ServerWsEvent } from '../sync/transport';
import type {
  ConflictDetail,
  DevicePresence,
  OpCategory,
  OperationalState,
  OperationIn,
  OpResult,
  RemoteOpBroadcast,
  Role,
  SyncMetrics,
  TelemetryEvent,
} from '../types/state';

const identity: DeviceIdentity = getDeviceIdentity();
let hlc = new HybridLogicalClock(identity.deviceId);
let transport: StateSyncTransport | null = null;
let initialized = false;

const debouncedUiTimers = new Map<string, number>();
const pendingDebouncedOps = new Map<string, OperationIn>();

function byteLength(payload: unknown): number {
  return new TextEncoder().encode(JSON.stringify(payload)).length;
}

export interface WorkspaceStore {
  identity: DeviceIdentity;
  state: OperationalState;
  fieldClocks: Record<string, string>;
  currentSeq: number;
  currentHlc: string;
  stateHash: string;
  hashConvergedPulse: boolean;
  liveRole: Role;
  permissionDriftActive: boolean;
  permissionDriftMessage: string | null;

  // Connectivity & Sync telemetry
  isBooting: boolean;
  browserOnline: boolean;
  isSimulatedOffline: boolean;
  wsConnected: boolean;
  isSyncing: boolean;
  outbox: OperationIn[];
  conflicts: ConflictDetail[];
  activeDevices: DevicePresence[];
  telemetry: TelemetryEvent[];
  metrics: SyncMetrics;

  // Resume Narrative Banner & Modals
  resumeBannerVisible: boolean;
  resumeSummary: string;
  resumeSourceDevice: string;
  resumeTimestamp: string;
  highlightedFieldPath: string | null;
  qrModalOpen: boolean;

  // Time-Travel Event-Sourced Replay
  isReplayMode: boolean;
  replayLoading: boolean;
  replayOps: RemoteOpBroadcast[];
  replayBaseState: OperationalState | null;
  liveStateBackup: OperationalState | null;
  replayCursor: number;

  // Actions
  initialize: () => Promise<void>;
  mutateField: (
    fieldPath: string,
    newValue: unknown,
    category?: OpCategory,
    options?: { debounceMs?: number; forceOverwrite?: boolean }
  ) => void;
  updateFormula: (formula: string) => void;
  updateFilters: (patch: Partial<OperationalState['calculations']['activeFilters']>) => void;
  addNewWidget: (title: string, type: 'kpi' | 'line_chart' | 'bar_chart' | 'table') => void;
  startBackendExportJob: () => Promise<void>;
  flushOutbox: () => Promise<void>;
  resolveConflict: (
    opId: string,
    strategy: 'keep_mine' | 'accept_remote' | 'custom_merge',
    customValue?: unknown
  ) => Promise<void>;
  toggleSimulatedOffline: () => Promise<void>;
  simulateSevenDayReturn: () => Promise<void>;
  setDemoRole: (role: Role) => Promise<void>;
  resetDemoWorkspace: () => Promise<void>;
  dismissResumeBanner: () => void;
  jumpToRestoredContext: () => void;
  discardLocalSandboxChanges: () => Promise<void>;
  exportSandboxDraftJson: () => string;
  setQrModalOpen: (open: boolean) => void;
  enterReplayMode: () => Promise<void>;
  scrubReplay: (cursor: number) => void;
  exitReplayMode: () => void;
}

function pushTelemetry(
  existing: TelemetryEvent[],
  entry: Omit<TelemetryEvent, 'id' | 'timestamp'>
): TelemetryEvent[] {
  const item: TelemetryEvent = {
    id: generateUUID(),
    timestamp: new Date().toLocaleTimeString(),
    ...entry,
  };
  return [item, ...existing].slice(0, 50);
}

const initialDefaultState = recomputeDerivedState(buildDefaultState());
const initialSnapshotBytes = byteLength(initialDefaultState);

export const useWorkspaceStore = create<WorkspaceStore>((set, get) => {
  const isEffectivelyOnline = (): boolean => {
    const s = get();
    return s.browserOnline && !s.isSimulatedOffline;
  };

  const triggerHashPulse = () => {
    set({ hashConvergedPulse: true });
    window.setTimeout(() => set({ hashConvergedPulse: false }), 1500);
  };

  const persistSnapshotNow = async () => {
    const s = get();
    const targetState = s.isReplayMode && s.liveStateBackup ? s.liveStateBackup : s.state;
    await saveLocalSnapshot(identity.dbName, {
      state: targetState,
      fieldClocks: s.fieldClocks,
      lastSeq: s.currentSeq,
      hlc: hlc.current(),
    });
  };

  const handleOpResults = async (
    results: OpResult[],
    serverSeq: number,
    serverRole: Role,
    resumeSummary: string
  ) => {
    const ackedIds: string[] = [];
    const newConflicts: ConflictDetail[] = [];
    let driftDetected = false;
    let driftReason: string | null = null;
    let ackCount = 0;
    let rbacCount = 0;
    const updatedClocks = { ...get().fieldClocks };
    let nextTelemetry = get().telemetry;

    for (const r of results) {
      if (r.status === 'ACK' || r.status === 'LWW_IGNORED') {
        ackedIds.push(r.op_id);
        if (r.status === 'ACK') ackCount += 1;
        if (r.applied_hlc) {
          updatedClocks[r.field_path] = r.applied_hlc;
          hlc.receive(r.applied_hlc);
        }
        nextTelemetry = pushTelemetry(nextTelemetry, {
          direction: 'SYSTEM',
          fieldPath: r.field_path,
          hlc: r.applied_hlc || hlc.current(),
          summary:
            r.status === 'ACK' ? `ACK seq #${r.server_seq}` : 'LWW superseded by newer UI state',
        });
      } else if (r.status === 'CONFLICT' && r.conflict) {
        ackedIds.push(r.op_id);
        newConflicts.push(r.conflict);
        updatedClocks[r.field_path] = r.conflict.remote_hlc;
        hlc.receive(r.conflict.remote_hlc);
        nextTelemetry = pushTelemetry(nextTelemetry, {
          direction: 'CONFLICT',
          fieldPath: r.field_path,
          hlc: r.conflict.remote_hlc,
          summary:
            r.conflict.remote_value === '__TOMBSTONED__'
              ? `Edit-vs-Delete conflict vs ${r.conflict.remote_device}`
              : `Split-brain conflict vs ${r.conflict.remote_device}`,
        });
      } else if (r.status === 'PERMISSION_DENIED') {
        driftDetected = true;
        rbacCount += 1;
        driftReason =
          r.reason ||
          'Your role changed to Viewer while offline. Unsaved edits are preserved in Local Recovery Sandbox.';
        nextTelemetry = pushTelemetry(nextTelemetry, {
          direction: 'RBAC',
          fieldPath: r.field_path,
          hlc: hlc.current(),
          summary: 'Blocked by live RBAC -> preserved in Local Sandbox',
        });
      }
    }

    await removeOutboxOps(identity.dbName, ackedIds);
    if (newConflicts.length > 0) {
      await saveConflicts(identity.dbName, newConflicts);
    }

    const remainingOutbox = await listOutboxOps(identity.dbName);
    const allConflicts = await listConflicts(identity.dbName);

    set((prev) => ({
      currentSeq: Math.max(prev.currentSeq, serverSeq),
      liveRole: serverRole,
      fieldClocks: updatedClocks,
      currentHlc: hlc.current(),
      outbox: remainingOutbox,
      conflicts: allConflicts,
      resumeSummary: resumeSummary || prev.resumeSummary,
      permissionDriftActive: driftDetected || (serverRole === 'viewer' && remainingOutbox.length > 0),
      permissionDriftMessage: driftDetected ? driftReason : prev.permissionDriftMessage,
      metrics: {
        ...prev.metrics,
        totalOpsCommitted: prev.metrics.totalOpsCommitted + ackCount,
        rbacBlocksCount: prev.metrics.rbacBlocksCount + rbacCount,
      },
      state: {
        ...prev.state,
        permissions: {
          roleAtLastEdit: serverRole,
          canEditLayout: serverRole !== 'viewer',
          canPublish: serverRole === 'admin',
          permissionDriftDetected: driftDetected || prev.permissionDriftActive,
        },
      },
      telemetry: nextTelemetry,
    }));

    if (ackedIds.length > 0 && allConflicts.length === 0) {
      triggerHashPulse();
    }
    await persistSnapshotNow();
  };

  const applyRemoteBroadcast = async (
    ops: RemoteOpBroadcast[],
    serverSeq: number,
    resumeSummary: string
  ) => {
    const inReplay = get().isReplayMode;
    let nextState = inReplay && get().liveStateBackup ? get().liveStateBackup! : get().state;
    const nextClocks = { ...get().fieldClocks };
    let nextTelemetry = get().telemetry;
    let lastChangedPath: string | null = null;
    let lastDevice = get().resumeSourceDevice;
    let autoMergedInc = 0;

    const pendingOutboxFields = new Set(get().outbox.map((o) => o.field_path));

    for (const op of ops) {
      if (op.device_id === identity.deviceId) continue;
      hlc.receive(op.new_hlc);

      if (pendingOutboxFields.has(op.field_path) && op.op_category !== 'ui_context') {
        continue;
      }

      const existingClock = nextClocks[op.field_path];
      if (!existingClock || compareHlc(op.new_hlc, existingClock) >= 0) {
        nextState = setByPath(nextState, op.field_path, op.new_value);
        nextClocks[op.field_path] = op.new_hlc;
        lastChangedPath = op.field_path;
        lastDevice = op.device_label;
        autoMergedInc += 1;
      }

      nextTelemetry = pushTelemetry(nextTelemetry, {
        direction: 'REMOTE',
        fieldPath: op.field_path,
        hlc: op.new_hlc,
        summary: `Auto-merged from ${op.device_label} (seq #${op.seq})`,
      });
    }

    nextState = recomputeDerivedState(nextState);

    if (inReplay) {
      set((prev) => ({
        liveStateBackup: nextState,
        fieldClocks: nextClocks,
        currentSeq: Math.max(prev.currentSeq, serverSeq),
        currentHlc: hlc.current(),
        resumeSummary,
        resumeSourceDevice: lastDevice,
        metrics: {
          ...prev.metrics,
          autoMergedCount: prev.metrics.autoMergedCount + autoMergedInc,
        },
        telemetry: nextTelemetry,
      }));
    } else {
      set((prev) => ({
        state: nextState,
        fieldClocks: nextClocks,
        currentSeq: Math.max(prev.currentSeq, serverSeq),
        currentHlc: hlc.current(),
        stateHash: computeStateHash(nextState),
        resumeSummary,
        resumeSourceDevice: lastDevice,
        highlightedFieldPath: lastChangedPath,
        metrics: {
          ...prev.metrics,
          autoMergedCount: prev.metrics.autoMergedCount + autoMergedInc,
        },
        telemetry: nextTelemetry,
      }));
      triggerHashPulse();
    }

    await persistSnapshotNow();

    if (lastChangedPath && !inReplay) {
      window.setTimeout(() => {
        if (get().highlightedFieldPath === lastChangedPath) {
          set({ highlightedFieldPath: null });
        }
      }, 2000);
    }
  };

  const handleWsEvent = async (event: ServerWsEvent) => {
    if (event.type === 'PRESENCE_UPDATE') {
      set({ activeDevices: event.devices });
      return;
    }

    if (event.type === 'OP_ACK') {
      await handleOpResults(event.results, event.current_seq, event.current_role, event.resume_summary);
      return;
    }

    if (event.type === 'OPS_BROADCAST') {
      await applyRemoteBroadcast(event.ops, event.current_seq, event.resume_summary);
      return;
    }

    if (event.type === 'JOB_PROGRESS') {
      set((prev) => {
        const nextState = setByPath(prev.state, 'pendingActions.exportJob', event.job);
        return {
          state: nextState,
          resumeSummary: event.resume_summary || prev.resumeSummary,
          telemetry: pushTelemetry(prev.telemetry, {
            direction: 'SYSTEM',
            fieldPath: 'jobs.export',
            hlc: hlc.current(),
            summary: `${event.job.progress}% — ${event.job.stageLabel}`,
          }),
        };
      });
      await persistSnapshotNow();
      return;
    }

    if (event.type === 'ROLE_CHANGED' && event.user_id === identity.userId) {
      const isDowngraded = event.role === 'viewer';
      set((prev) => ({
        liveRole: event.role,
        permissionDriftActive: isDowngraded && prev.outbox.length > 0,
        permissionDriftMessage: isDowngraded
          ? 'Live role changed to Viewer. Editing is now in Local Sandbox mode.'
          : null,
        state: {
          ...prev.state,
          permissions: {
            roleAtLastEdit: event.role,
            canEditLayout: event.role !== 'viewer',
            canPublish: event.role === 'admin',
            permissionDriftDetected: isDowngraded,
          },
        },
        telemetry: pushTelemetry(prev.telemetry, {
          direction: 'RBAC',
          fieldPath: 'permissions.role',
          hlc: hlc.current(),
          summary: `Workspace role updated to '${event.role}'`,
        }),
      }));
      return;
    }

    if (event.type === 'WORKSPACE_RESET') {
      await clearAllLocalData(identity.dbName);
      hlc = new HybridLogicalClock(identity.deviceId);
      const cleanSnap = recomputeDerivedState(event.snapshot);
      const snapBytes = byteLength(cleanSnap);
      set((prev) => ({
        state: cleanSnap,
        fieldClocks: {},
        currentSeq: 0,
        currentHlc: hlc.current(),
        stateHash: computeStateHash(cleanSnap),
        liveRole: 'editor',
        permissionDriftActive: false,
        permissionDriftMessage: null,
        outbox: [],
        conflicts: [],
        resumeBannerVisible: false,
        resumeSummary: event.resume_summary,
        isReplayMode: false,
        replayOps: [],
        replayBaseState: null,
        liveStateBackup: null,
        replayCursor: 0,
        metrics: {
          ...prev.metrics,
          checkpointHydrateMs: null,
          lastDeltaBytes: 0,
          fullSnapshotBytes: snapBytes,
          bandwidthSavedPct: 0,
          isSevenDayReturn: false,
          totalOpsCommitted: 0,
          autoMergedCount: 0,
          conflictsResolvedCount: 0,
          rbacBlocksCount: 0,
        },
        telemetry: pushTelemetry([], {
          direction: 'SYSTEM',
          fieldPath: 'workspace',
          hlc: hlc.current(),
          summary: 'Workspace reset to clean demo seed',
        }),
      }));
      await persistSnapshotNow();
    }
  };

  const dispatchOpToOutboxAndNetwork = async (op: OperationIn) => {
    const deltaBytes = byteLength(op);
    const fullBytes = byteLength(get().state);
    const savedPct = Math.max(0, Math.round((1 - deltaBytes / Math.max(1, fullBytes)) * 1000) / 10);

    await enqueueOutboxOp(identity.dbName, op);
    const updatedOutbox = await listOutboxOps(identity.dbName);

    set((prev) => ({
      outbox: updatedOutbox,
      currentHlc: op.new_hlc,
      metrics: {
        ...prev.metrics,
        lastDeltaBytes: deltaBytes,
        fullSnapshotBytes: fullBytes,
        bandwidthSavedPct: savedPct,
      },
      telemetry: pushTelemetry(prev.telemetry, {
        direction: 'LOCAL',
        fieldPath: op.field_path,
        hlc: op.new_hlc,
        summary: isEffectivelyOnline()
          ? `Dispatched ${deltaBytes} B delta (${savedPct}% smaller than snapshot)`
          : `Queued offline in IndexedDB (${updatedOutbox.length} pending)`,
      }),
    }));

    transport?.broadcastToSiblingTabs(op);
    await persistSnapshotNow();

    if (isEffectivelyOnline()) {
      await get().flushOutbox();
    }
  };

  return {
    identity,
    state: initialDefaultState,
    fieldClocks: {},
    currentSeq: 0,
    currentHlc: hlc.current(),
    stateHash: computeStateHash(initialDefaultState),
    hashConvergedPulse: false,
    liveRole: 'editor',
    permissionDriftActive: false,
    permissionDriftMessage: null,

    isBooting: true,
    browserOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    isSimulatedOffline: false,
    wsConnected: false,
    isSyncing: false,
    outbox: [],
    conflicts: [],
    activeDevices: [],
    telemetry: [],
    metrics: {
      coldBootMs: null,
      checkpointHydrateMs: null,
      lastDeltaBytes: 0,
      fullSnapshotBytes: initialSnapshotBytes,
      bandwidthSavedPct: 0,
      isSevenDayReturn: false,
      totalOpsCommitted: 0,
      autoMergedCount: 0,
      conflictsResolvedCount: 0,
      rbacBlocksCount: 0,
      tabSyncCount: 0,
    },

    resumeBannerVisible: false,
    resumeSummary: '',
    resumeSourceDevice: '',
    resumeTimestamp: '',
    highlightedFieldPath: null,
    qrModalOpen: false,

    isReplayMode: false,
    replayLoading: false,
    replayOps: [],
    replayBaseState: null,
    liveStateBackup: null,
    replayCursor: 0,

    initialize: async () => {
      if (initialized) return;
      initialized = true;

      // 1. Measure real Cold-Boot Hydration latency from IndexedDB
      const bootStart = performance.now();
      const [localSnap, localOutbox, localConflicts] = await Promise.all([
        loadLocalSnapshot(identity.dbName),
        listOutboxOps(identity.dbName),
        listConflicts(identity.dbName),
      ]);
      const bootElapsedMs = Math.round((performance.now() - bootStart) * 10) / 10;

      if (localSnap) {
        hlc = new HybridLogicalClock(identity.deviceId, localSnap.hlc);
        const normalized = recomputeDerivedState(localSnap.state);
        set((prev) => ({
          state: normalized,
          fieldClocks: localSnap.fieldClocks,
          currentSeq: localSnap.lastSeq,
          currentHlc: hlc.current(),
          stateHash: computeStateHash(normalized),
          outbox: localOutbox,
          conflicts: localConflicts,
          metrics: {
            ...prev.metrics,
            coldBootMs: bootElapsedMs,
            fullSnapshotBytes: byteLength(normalized),
          },
          telemetry: pushTelemetry([], {
            direction: 'SYSTEM',
            fieldPath: 'indexeddb.boot',
            hlc: hlc.current(),
            summary: `Cold-boot hydrated in ${bootElapsedMs} ms (+ ${localOutbox.length} queued ops)`,
          }),
        }));
      }

      // 2. Wire Transport (WebSocket + Zero-Network BroadcastChannel)
      transport = new StateSyncTransport(identity, {
        onConnectionChange: (connected) => {
          set({ wsConnected: connected });
          if (connected && !get().isSimulatedOffline) {
            void get().flushOutbox();
          }
        },
        onWsEvent: (event) => {
          void handleWsEvent(event);
        },
        onTabBroadcast: (op) => {
          if (op.device_id !== identity.deviceId || get().isReplayMode) return;
          set((prev) => {
            const patched = recomputeDerivedState(setByPath(prev.state, op.field_path, op.new_value));
            return {
              state: patched,
              stateHash: computeStateHash(patched),
              metrics: {
                ...prev.metrics,
                tabSyncCount: prev.metrics.tabSyncCount + 1,
              },
              telemetry: pushTelemetry(prev.telemetry, {
                direction: 'TAB_SYNC',
                fieldPath: op.field_path,
                hlc: op.new_hlc,
                summary: 'Sibling tab synced via BroadcastChannel (0 network bytes, <1ms)',
              }),
            };
          });
        },
      });

      // 3. Browser connectivity + Crash-Safety Flush Hooks
      window.addEventListener('online', () => {
        set({ browserOnline: true });
        if (!get().isSimulatedOffline) {
          transport?.connectWebSocket();
          void get().flushOutbox();
        }
      });

      window.addEventListener('offline', () => {
        set({ browserOnline: false, wsConnected: false });
      });

      const flushPendingBeforeExit = () => {
        const urgentOps: OperationIn[] = [];
        pendingDebouncedOps.forEach((op) => urgentOps.push(op));
        pendingDebouncedOps.clear();
        debouncedUiTimers.forEach((timerId) => window.clearTimeout(timerId));
        debouncedUiTimers.clear();

        if (urgentOps.length > 0 && isEffectivelyOnline()) {
          transport?.sendBeaconFlush(urgentOps);
        }
        void persistSnapshotNow();
      };

      window.addEventListener('pagehide', flushPendingBeforeExit);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          flushPendingBeforeExit();
        }
      });

      // 4. Reconcile with Backend & Build Cross-Device Resume Banner
      if (navigator.onLine) {
        try {
          const syncStart = performance.now();
          await transport.ensureSessionToken();
          const resume = await transport.fetchResumeContext();
          const syncElapsedMs = Math.round((performance.now() - syncStart) * 10) / 10;

          let mergedState = resume.snapshot;
          const mergedClocks = { ...resume.field_clocks };
          Object.values(mergedClocks).forEach((clockStr) => hlc.receive(clockStr));

          for (const queuedOp of localOutbox) {
            mergedState = setByPath(mergedState, queuedOp.field_path, queuedOp.new_value);
            hlc.receive(queuedOp.new_hlc);
          }
          mergedState = recomputeDerivedState(mergedState);

          const hasMeaningfulResume =
            resume.current_seq > 0 ||
            localOutbox.length > 0 ||
            resume.last_device_id !== identity.deviceId;

          set((prev) => ({
            state: {
              ...mergedState,
              permissions: {
                roleAtLastEdit: resume.current_role,
                canEditLayout: resume.current_role !== 'viewer',
                canPublish: resume.current_role === 'admin',
                permissionDriftDetected:
                  resume.current_role === 'viewer' && localOutbox.length > 0,
              },
            },
            fieldClocks: mergedClocks,
            currentSeq: resume.current_seq,
            currentHlc: hlc.current(),
            stateHash: computeStateHash(mergedState),
            liveRole: resume.current_role,
            activeDevices: resume.active_devices,
            resumeBannerVisible: hasMeaningfulResume,
            resumeSummary: resume.resume_summary,
            resumeSourceDevice: resume.last_device_label,
            resumeTimestamp: resume.last_updated_at,
            isBooting: false,
            metrics: {
              ...prev.metrics,
              checkpointHydrateMs: syncElapsedMs,
              fullSnapshotBytes: byteLength(mergedState),
              totalOpsCommitted: Math.max(prev.metrics.totalOpsCommitted, resume.current_seq),
            },
            telemetry: pushTelemetry(prev.telemetry, {
              direction: 'SYSTEM',
              fieldPath: 'workspace.resume',
              hlc: hlc.current(),
              summary: `Synced checkpoint #${resume.current_seq} in ${syncElapsedMs} ms`,
            }),
          }));

          await persistSnapshotNow();
          transport.connectWebSocket();

          if (localOutbox.length > 0) {
            await get().flushOutbox();
          }
        } catch {
          set({ isBooting: false });
        }
      } else {
        set({ isBooting: false });
      }
    },

    mutateField: (fieldPath, newValue, category = 'domain', options) => {
      if (get().isReplayMode) return;

      const prevState = get().state;
      const oldValue = getByPath(prevState, fieldPath);
      const nextState = recomputeDerivedState(setByPath(prevState, fieldPath, newValue));
      const baseHlc = get().fieldClocks[fieldPath] ?? null;
      const newHlc = hlc.tick();

      const op: OperationIn = {
        op_id: generateUUID(),
        device_id: identity.deviceId,
        device_label: identity.deviceLabel,
        field_path: fieldPath,
        base_hlc: baseHlc,
        new_hlc: newHlc,
        old_value: oldValue ?? null,
        new_value: newValue,
        op_category: category,
        force_overwrite: options?.forceOverwrite ?? false,
      };

      set({
        state: nextState,
        currentHlc: newHlc,
        stateHash: computeStateHash(nextState),
      });

      const debounceMs = options?.debounceMs ?? (category === 'ui_context' ? 300 : 0);

      if (debounceMs > 0) {
        const existingTimer = debouncedUiTimers.get(fieldPath);
        if (existingTimer !== undefined) {
          window.clearTimeout(existingTimer);
        }
        pendingDebouncedOps.set(fieldPath, op);
        const timerId = window.setTimeout(() => {
          debouncedUiTimers.delete(fieldPath);
          const latestOp = pendingDebouncedOps.get(fieldPath);
          pendingDebouncedOps.delete(fieldPath);
          if (latestOp) {
            void dispatchOpToOutboxAndNetwork(latestOp);
          }
        }, debounceMs);
        debouncedUiTimers.set(fieldPath, timerId);
      } else {
        void dispatchOpToOutboxAndNetwork(op);
      }
    },

    // BUG 1 FIX: Sync ONLY raw formula input; preview & error recompute deterministically
    updateFormula: (formula) => {
      get().mutateField('calculations.draftFormula', formula, 'domain');
    },

    updateFilters: (patch) => {
      const current = get().state.calculations.activeFilters;
      const nextFilters = { ...current, ...patch };
      get().mutateField('calculations.activeFilters', nextFilters, 'domain');
    },

    addNewWidget: (title, type) => {
      const id = `w${Date.now().toString().slice(-4)}`;
      const activeCount = Object.values(get().state.widgets).filter((w) => !w.deleted).length;
      const widget = {
        id,
        title: title.trim() || 'Custom KPI Metric',
        type,
        x: (activeCount % 3) * 4,
        y: Math.floor(activeCount / 3) * 2,
        w: 4,
        h: 2,
        metricField: 'custom_metric',
        value: type === 'kpi' ? '$328,400' : '94.2%',
        delta: '+6.1%',
        isDirty: true,
        deleted: false,
      };
      get().mutateField(`widgets.${id}`, widget, 'domain');
      get().mutateField('uiContext.selectedWidgetId', id, 'ui_context', { debounceMs: 0 });
    },

    startBackendExportJob: async () => {
      if (!transport || !isEffectivelyOnline()) return;
      const draft = get().state.pendingActions.draftPayload;
      try {
        const job = await transport.startExportJob({
          reportTitle: draft.reportTitle || 'Q4 Executive KPI Report',
          format: draft.format || 'PDF',
          recipientEmail: draft.recipientEmail || 'cfo@company.com',
        });
        set((prev) => ({
          state: setByPath(prev.state, 'pendingActions.exportJob', job),
        }));
        await persistSnapshotNow();
      } catch {
        // Ignore network failure while offline
      }
    },

    flushOutbox: async () => {
      if (!isEffectivelyOnline() || get().isSyncing || !transport) return;
      const queued = await listOutboxOps(identity.dbName);
      if (queued.length === 0) return;

      set({ isSyncing: true });
      try {
        const sentViaWs = transport.sendOpsOverWs(queued);
        if (!sentViaWs) {
          const response = await transport.pushOpsHttp(queued);
          await handleOpResults(
            response.results,
            response.current_seq,
            response.current_role,
            response.resume_summary
          );
        }
      } catch {
        // Keep ops safely in IndexedDB outbox until next retry
      } finally {
        set({ isSyncing: false });
      }
    },

    // BUG 2 FIX: Clean Edit-vs-Delete Tombstone resolution
    resolveConflict: async (opId, strategy, customValue) => {
      const conflict = get().conflicts.find((c) => c.op_id === opId);
      if (!conflict) return;

      await removeConflict(identity.dbName, opId);
      const remainingConflicts = await listConflicts(identity.dbName);
      set((prev) => ({
        conflicts: remainingConflicts,
        metrics: {
          ...prev.metrics,
          conflictsResolvedCount: prev.metrics.conflictsResolvedCount + 1,
        },
      }));

      const isTombstoneConflict = conflict.remote_value === '__TOMBSTONED__';
      const parts = conflict.field_path.split('.');
      const widgetId = parts[0] === 'widgets' && parts.length >= 2 ? parts[1] : null;

      if (strategy === 'accept_remote') {
        const patched = isTombstoneConflict && widgetId
          ? setByPath(get().state, `widgets.${widgetId}.deleted`, true)
          : setByPath(get().state, conflict.field_path, conflict.remote_value);
        const nextState = recomputeDerivedState(patched);

        set((prev) => ({
          state: nextState,
          stateHash: computeStateHash(nextState),
          fieldClocks: { ...prev.fieldClocks, [conflict.field_path]: conflict.remote_hlc },
          telemetry: pushTelemetry(prev.telemetry, {
            direction: 'CONFLICT',
            fieldPath: conflict.field_path,
            hlc: conflict.remote_hlc,
            summary: isTombstoneConflict
              ? `Accepted widget deletion from ${conflict.remote_device}`
              : `Accepted remote value from ${conflict.remote_device}`,
          }),
        }));
        triggerHashPulse();
        await persistSnapshotNow();
        return;
      }

      if (isTombstoneConflict && widgetId) {
        get().mutateField(`widgets.${widgetId}.deleted`, false, 'domain', { forceOverwrite: true });
      }

      const finalValue = strategy === 'custom_merge' ? customValue : conflict.local_value;
      set((prev) => ({
        fieldClocks: { ...prev.fieldClocks, [conflict.field_path]: conflict.remote_hlc },
      }));
      get().mutateField(conflict.field_path, finalValue, 'domain', { forceOverwrite: true });
    },

    toggleSimulatedOffline: async () => {
      const goingOffline = !get().isSimulatedOffline;
      set((prev) => ({
        isSimulatedOffline: goingOffline,
        telemetry: pushTelemetry(prev.telemetry, {
          direction: 'SYSTEM',
          fieldPath: 'network.chaos',
          hlc: hlc.current(),
          summary: goingOffline
            ? 'Simulated network outage ON — writes now buffer in IndexedDB'
            : 'Network restored — flushing IndexedDB outbox...',
        }),
      }));

      if (goingOffline) {
        transport?.disconnectWebSocket();
      } else {
        transport?.connectWebSocket();
        await get().flushOutbox();
      }
    },

    simulateSevenDayReturn: async () => {
      if (!transport) return;
      if (get().isReplayMode) {
        get().exitReplayMode();
      }

      await clearAllLocalData(identity.dbName);
      set({
        isSimulatedOffline: false,
        outbox: [],
        conflicts: [],
        resumeBannerVisible: false,
      });

      const start = performance.now();
      const resume = await transport.fetchResumeContext();
      const elapsedMs = Math.round((performance.now() - start) * 10) / 10;

      Object.values(resume.field_clocks).forEach((clockStr) => hlc.receive(clockStr));
      const sevenDaysAgoIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const normalized = recomputeDerivedState(resume.snapshot);

      set((prev) => ({
        state: normalized,
        fieldClocks: resume.field_clocks,
        currentSeq: resume.current_seq,
        currentHlc: hlc.current(),
        stateHash: computeStateHash(normalized),
        liveRole: resume.current_role,
        activeDevices: resume.active_devices,
        resumeBannerVisible: true,
        resumeSummary: resume.resume_summary,
        resumeSourceDevice: resume.last_device_label,
        resumeTimestamp: sevenDaysAgoIso,
        metrics: {
          ...prev.metrics,
          checkpointHydrateMs: elapsedMs,
          fullSnapshotBytes: byteLength(normalized),
          isSevenDayReturn: true,
        },
        telemetry: pushTelemetry(prev.telemetry, {
          direction: 'SYSTEM',
          fieldPath: 'checkpoint.7d_return',
          hlc: hlc.current(),
          summary: `Cleared local cache & restored compacted checkpoint #${resume.current_seq} in ${elapsedMs} ms`,
        }),
      }));

      triggerHashPulse();
      await persistSnapshotNow();
      transport.connectWebSocket();
    },

    setDemoRole: async (role) => {
      if (!transport) return;
      await transport.updateRoleDemo(role);
    },

    resetDemoWorkspace: async () => {
      if (!transport) return;
      await transport.resetWorkspaceDemo();
    },

    dismissResumeBanner: () =>
      set((prev) => ({
        resumeBannerVisible: false,
        metrics: { ...prev.metrics, isSevenDayReturn: false },
      })),

    // BUG 3 FIX: Semantic Viewport Anchoring (DOM anchor -> scrollRatio fallback)
    jumpToRestoredContext: () => {
      const ui = get().state.uiContext;
      const anchorId = ui.canvasScroll.anchorId || ui.selectedWidgetId;

      if (anchorId) {
        const anchorEl = document.querySelector(`[data-sync-anchor="${anchorId}"]`);
        if (anchorEl) {
          anchorEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      } else {
        const canvasEl = document.getElementById('statesync-canvas-scroll');
        if (canvasEl) {
          const maxScroll = Math.max(0, canvasEl.scrollHeight - canvasEl.clientHeight);
          const ratio = ui.canvasScroll.scrollRatio ?? 0;
          const targetTop = ratio > 0 ? Math.round(ratio * maxScroll) : ui.canvasScroll.y;
          canvasEl.scrollTo({ top: targetTop, behavior: 'smooth' });
        }
      }

      set((prev) => ({
        highlightedFieldPath: ui.selectedWidgetId ? `widgets.${ui.selectedWidgetId}` : 'workflow',
        resumeBannerVisible: false,
        metrics: { ...prev.metrics, isSevenDayReturn: false },
      }));
      window.setTimeout(() => set({ highlightedFieldPath: null }), 2200);
    },

    discardLocalSandboxChanges: async () => {
      await clearOutbox(identity.dbName);
      if (transport && isEffectivelyOnline()) {
        const resume = await transport.fetchResumeContext();
        const normalized = recomputeDerivedState(resume.snapshot);
        set({
          state: normalized,
          fieldClocks: resume.field_clocks,
          currentSeq: resume.current_seq,
          stateHash: computeStateHash(normalized),
          outbox: [],
          permissionDriftActive: false,
          permissionDriftMessage: null,
        });
        await persistSnapshotNow();
      }
    },

    exportSandboxDraftJson: () => {
      const s = get();
      return JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          device: s.identity.deviceLabel,
          role: s.liveRole,
          unsyncedOps: s.outbox,
          operationalState: s.state,
        },
        null,
        2
      );
    },

    setQrModalOpen: (open) => set({ qrModalOpen: open }),

    enterReplayMode: async () => {
      if (!transport || get().isReplayMode) return;
      set({ replayLoading: true });
      try {
        const history = await transport.fetchOperationHistory();
        const backup = structuredClone(get().state);
        const total = history.ops.length;
        let reconstructed = structuredClone(history.initial_state);
        for (const op of history.ops) {
          reconstructed = setByPath(reconstructed, op.field_path, op.new_value);
        }
        reconstructed = recomputeDerivedState(reconstructed);

        set((prev) => ({
          isReplayMode: true,
          replayLoading: false,
          replayOps: history.ops,
          replayBaseState: history.initial_state,
          liveStateBackup: backup,
          replayCursor: total,
          state: reconstructed,
          stateHash: computeStateHash(reconstructed),
          telemetry: pushTelemetry(prev.telemetry, {
            direction: 'SYSTEM',
            fieldPath: 'replay.enter',
            hlc: hlc.current(),
            summary: `Loaded ${total} event-sourced operations for Time-Travel Replay`,
          }),
        }));
      } catch {
        set({ replayLoading: false });
      }
    },

    scrubReplay: (cursor) => {
      const { isReplayMode, replayOps, replayBaseState } = get();
      if (!isReplayMode || !replayBaseState) return;
      const clamped = Math.max(0, Math.min(replayOps.length, cursor));
      let reconstructed = structuredClone(replayBaseState);
      for (let i = 0; i < clamped; i += 1) {
        const op = replayOps[i];
        reconstructed = setByPath(reconstructed, op.field_path, op.new_value);
      }
      reconstructed = recomputeDerivedState(reconstructed);
      set({
        replayCursor: clamped,
        state: reconstructed,
        stateHash: computeStateHash(reconstructed),
      });
    },

    exitReplayMode: () => {
      const { liveStateBackup } = get();
      if (!get().isReplayMode) return;
      const restored = liveStateBackup ?? get().state;
      set({
        isReplayMode: false,
        replayOps: [],
        replayBaseState: null,
        liveStateBackup: null,
        replayCursor: 0,
        state: restored,
        stateHash: computeStateHash(restored),
      });
    },
  };
});