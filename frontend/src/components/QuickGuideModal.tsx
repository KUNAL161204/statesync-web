import { useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  Cpu,
  FileSpreadsheet,
  History,
  Layers,
  Moon,
  QrCode,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';

interface QuickGuideModalProps {
  open: boolean;
  onClose: () => void;
  onToggleTheme: () => void;
}

export function QuickGuideModal({ open, onClose, onToggleTheme }: QuickGuideModalProps) {
  const [tab, setTab] = useState<'guide' | 'architecture'>('guide');
  const {
    metrics,
    currentSeq,
    stateHash,
    outbox,
    mutateField,
    setQrModalOpen,
    toggleSimulatedOffline,
    enterReplayMode,
    simulateSevenDayReturn,
  } = useWorkspaceStore();

  if (!open) return null;

  const trySteps = [
    {
      title: '1. Crash Mid-Form & Resume Server Job',
      desc: 'Open the 3-step Export Wizard, type half an email on Step 2, or kick off the 6-second backend Export Job and close the tab—both resume seamlessly.',
      icon: FileSpreadsheet,
      cta: 'Open Wizard',
      onClick: () => {
        mutateField('pendingActions.activeModal', 'EXPORT_REPORT', 'pending_action');
        mutateField('pendingActions.modalStep', 2, 'pending_action');
        onClose();
      },
    },
    {
      title: '2. Hand Off to Another Device via QR',
      desc: 'Scan the QR code on your phone (or open 2nd Device) to reconstruct your exact module, workflow stage, unsaved formula, and semantic scroll anchor.',
      icon: QrCode,
      cta: 'Show QR',
      onClick: () => {
        onClose();
        setQrModalOpen(true);
      },
    },
    {
      title: '3. Offline Split-Brain & Tombstone Conflict',
      desc: 'Go Offline, edit a KPI formula or widget title, change or delete it on Device B, then Go Online to launch the deterministic 3-Way Conflict Resolver.',
      icon: WifiOff,
      cta: 'Go Offline',
      onClick: () => {
        void toggleSimulatedOffline();
        onClose();
      },
    },
    {
      title: '4. Event-Sourced Time-Travel & 7-Day Return',
      desc: 'Replay every HLC operation chronologically from seq #0, or clear local IndexedDB to simulate returning 7 days later.',
      icon: History,
      cta: 'Launch Replay',
      onClick: () => {
        void enterReplayMode();
        onClose();
      },
    },
  ];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-toast-in max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
      >
        {/* Header + 2-Tab Switcher */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">StateSync Platform</h2>
              <p className="text-xs text-slate-500">
                Local-first cross-device operational state reconstruction engine
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTab('guide')}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  tab === 'guide' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                Quick Start
              </button>
              <button
                type="button"
                onClick={() => setTab('architecture')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                  tab === 'architecture' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Cpu className="h-3 w-3" />
                <span>Architecture &amp; Proof</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {tab === 'guide' ? (
          <>
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-semibold text-slate-900">2 Modules · 1 Sync Kernel</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Switch between <strong>BI Studio</strong> and <strong>Incident Review</strong> in the sub-bar to prove platform reusability.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-semibold text-slate-900">Interactive Builder Canvas</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Drag widgets to swap, double-click titles to rename inline, or scroll—every viewport anchor syncs across screen sizes.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-semibold text-slate-900">Right Inspector Drawer</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Edit KPI scratchpad formulas, switch chart types (including tables), or toggle live RBAC roles for Permission Drift tests.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-semibold text-slate-900">Floating Sync Lab &amp; Ctrl+K</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Open the bottom floating pill for Offline mode, Outbox queue, Time-Travel Replay, or press <kbd className="font-mono">Ctrl+K</kbd>.
                </p>
              </div>
            </div>

            <div className="mt-5">
              <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                <span>Try These Live Scenarios</span>
              </div>
              <div className="space-y-2">
                {trySteps.map((step) => {
                  const Icon = step.icon;
                  return (
                    <div
                      key={step.title}
                      className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center"
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                          <Icon className="h-3.5 w-3.5" />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-slate-900">{step.title}</p>
                          <p className="mt-0.5 text-[11px] text-slate-500">{step.desc}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={step.onClick}
                        className="inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                      >
                        <span>{step.cta}</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        ) : (
          /* TAB 2: Live Architecture & Engineering Benchmarks */
          <div className="mt-4 space-y-4">
            {/* Live Telemetry Proof Counters */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[10px] font-semibold uppercase text-slate-500">Cold Boot</p>
                <p className="mt-1 font-mono text-lg font-bold tabular-nums text-emerald-600">
                  {metrics.coldBootMs !== null ? `${metrics.coldBootMs} ms` : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[10px] font-semibold uppercase text-slate-500">Bandwidth Saved</p>
                <p className="mt-1 font-mono text-lg font-bold tabular-nums text-indigo-600">
                  {metrics.bandwidthSavedPct > 0 ? `${metrics.bandwidthSavedPct}%` : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[10px] font-semibold uppercase text-slate-500">Ops / Auto-Merged</p>
                <p className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900">
                  {Math.max(currentSeq, metrics.totalOpsCommitted)} / {metrics.autoMergedCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[10px] font-semibold uppercase text-slate-500">State Hash</p>
                <p className="mt-1 font-mono text-lg font-bold tabular-nums text-indigo-600">
                  {stateHash}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 font-mono text-xs">
              <div className="rounded-lg border border-slate-200 px-3 py-2 text-slate-600">
                Conflicts Resolved: <strong className="text-slate-900">{metrics.conflictsResolvedCount}</strong>
              </div>
              <div className="rounded-lg border border-slate-200 px-3 py-2 text-slate-600">
                RBAC Drift Blocks: <strong className="text-slate-900">{metrics.rbacBlocksCount}</strong>
              </div>
              <div className="rounded-lg border border-slate-200 px-3 py-2 text-slate-600">
                0-Byte Tab Syncs: <strong className="text-slate-900">{metrics.tabSyncCount}</strong>
              </div>
              <div className="rounded-lg border border-slate-200 px-3 py-2 text-slate-600">
                Outbox Depth: <strong className="text-slate-900">{outbox.length}</strong>
              </div>
            </div>

            {/* Two-Plane Architecture Explanation */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5">
                <p className="text-xs font-semibold text-indigo-900">
                  Plane A · Domain &amp; Pending Actions
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  Widgets, formulas, incident drafts, workflow stages, and modals. Uses <strong>Hybrid Logical Clocks</strong>, <strong>soft tombstones</strong>, disjoint auto-merge, strict 3-way conflict halts, and live server RBAC verification.
                </p>
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3.5">
                <p className="text-xs font-semibold text-sky-900">
                  Plane B · Ephemeral UI Micro-State
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  Semantic viewport anchor + scroll ratio, active module, selected component, inspector tab, and synced dark mode. Uses <strong>320ms debounced coalescing</strong>, <strong>HLC LWW</strong>, and <code>sendBeacon</code> exit flushes.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-[11px] leading-relaxed text-slate-600">
              <strong className="text-slate-900">Why Hybrid Two-Plane instead of pure CRDTs?</strong>{' '}
              Character-level CRDTs silently merge conflicting business formulas into corrupted syntax and cannot enforce server-side RBAC revocations. StateSync combines CRDT-style automatic merging on disjoint fields with deterministic 3-way human merge on same-field collisions, live RBAC sandbox protection, and O(1) compacted checkpoints for multi-day returns.
            </div>
          </div>
        )}

        {/* Quick Footer Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <Moon className="h-3.5 w-3.5 text-indigo-600" />
              <span>Synced Dark Mode</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void simulateSevenDayReturn();
                onClose();
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <CalendarClock className="h-3.5 w-3.5 text-indigo-600" />
              <span>7-Day Return</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 items-center rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}