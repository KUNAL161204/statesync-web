import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Check,
  CheckCircle2,
  Download,
  GripVertical,
  Loader2,
  Lock,
  Pencil,
  SlidersHorizontal,
  Table2,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import type { WidgetItem } from '../types/state';
import { IncidentReviewModule } from './IncidentReviewModule';

function seedFromId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) {
    h = (h * 31 + id.charCodeAt(i)) % 97;
  }
  return h;
}

function MiniChartVisual({ widget }: { widget: WidgetItem }) {
  const seed = seedFromId(widget.id);

  if (widget.type === 'line_chart') {
    const p1 = 26 + (seed % 10);
    const p2 = 16 + ((seed * 3) % 14);
    const p3 = 12 + ((seed * 5) % 12);
    const p4 = 5 + (seed % 8);
    const pathD = `M 2 35 Q 32 ${p1}, 62 ${p2} T 122 ${p3} T 178 ${p4}`;

    return (
      <div className="mt-4">
        <svg viewBox="0 0 180 44" className="h-12 w-full overflow-visible">
          <path d={pathD} fill="none" stroke="#4f46e5" strokeWidth="2.25" strokeLinecap="round" />
          <path d={`${pathD} L 178 44 L 2 44 Z`} fill="rgba(79, 70, 229, 0.08)" />
          <circle cx="178" cy={p4} r="3.2" fill="#4f46e5" />
        </svg>
        <div className="mt-1 flex justify-between font-mono text-[10px] tabular-nums text-slate-400">
          <span>W1</span>
          <span>W2</span>
          <span>W3</span>
          <span>Now</span>
        </div>
      </div>
    );
  }

  if (widget.type === 'bar_chart') {
    const base = [42, 66, 54, 84, 60, 92, 52, 78];
    const bars = base.map((h, i) => {
      const shifted = Math.max(22, Math.min(96, h + (((seed + i * 13) % 21) - 10)));
      return { height: shifted, val: `$${(shifted * 2.4).toFixed(0)}k`, label: `D${i + 1}` };
    });

    return (
      <div className="mt-4">
        <div className="flex h-12 items-end gap-1.5">
          {bars.map((bar) => (
            <div
              key={bar.label}
              title={`${bar.label}: ${bar.val}`}
              className="group/bar relative flex h-full flex-1 items-end"
            >
              <div
                style={{ height: `${bar.height}%` }}
                className="w-full rounded-t-sm bg-indigo-500/75 transition-colors group-hover/bar:bg-indigo-600"
              />
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400">
          <span>Mon</span>
          <span>Thu</span>
          <span>Sun</span>
        </div>
      </div>
    );
  }

  if (widget.type === 'table') {
    const rows = [
      ['North America', '$642,100', '+12.4%'],
      ['EMEA', '$489,300', '+8.1%'],
      ['APAC', '$351,500', '+19.3%'],
    ];
    return (
      <div className="mt-4 overflow-hidden rounded-lg border border-slate-200/80 bg-slate-50/70">
        <table className="w-full text-left text-[11px]">
          <tbody className="divide-y divide-slate-200/60">
            {rows.map(([region, rev, delta]) => (
              <tr key={region}>
                <td className="px-2.5 py-1.5 font-medium text-slate-700">{region}</td>
                <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-600">
                  {rev}
                </td>
                <td className="px-2.5 py-1.5 text-right font-mono font-medium tabular-nums text-emerald-600">
                  {delta}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="mt-4 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500 ring-1 ring-slate-200/70">
      <span className="truncate">Warehouse Stream</span>
      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium tabular-nums text-emerald-600">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        99.98% fresh
      </span>
    </div>
  );
}

export function DashboardCanvas() {
  const {
    state,
    liveRole,
    outbox,
    conflicts,
    highlightedFieldPath,
    resumeSourceDevice,
    isReplayMode,
    mutateField,
    updateFilters,
    exportSandboxDraftJson,
  } = useWorkspaceStore();

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const draggedWidgetId = useRef<string | null>(null);
  const isRestoringScroll = useRef(false);

  const [editingWidgetId, setEditingWidgetId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  const activeModule = state.navigation.activeModule ?? 'dashboard';
  const widgets = Object.values(state.widgets)
    .filter((w) => !w.deleted)
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const selectedId = state.uiContext.selectedWidgetId;
  const activeTab = state.navigation.activeTab;
  const currentStage = state.workflow.currentStage;
  const exportJob = state.pendingActions.exportJob ?? null;

  // BUG 3 FIX: Semantic Viewport Anchoring across different screen sizes
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const { anchorId, scrollRatio } = state.uiContext.canvasScroll;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    if (maxScroll <= 0) return;

    const targetRatio = scrollRatio ?? 0;
    const currentRatio = el.scrollTop / maxScroll;
    if (Math.abs(currentRatio - targetRatio) > 0.14) {
      isRestoringScroll.current = true;
      const anchorEl = anchorId
        ? el.querySelector(`[data-sync-anchor="${anchorId}"]`)
        : null;
      if (anchorEl) {
        anchorEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        el.scrollTo({ top: Math.round(targetRatio * maxScroll), behavior: 'smooth' });
      }
      window.setTimeout(() => {
        isRestoringScroll.current = false;
      }, 400);
    }
  }, [state.uiContext.canvasScroll.scrollRatio, state.uiContext.canvasScroll.anchorId]);

  const handleScroll = () => {
    if (isRestoringScroll.current || !scrollRef.current) return;
    const el = scrollRef.current;
    const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
    const scrollRatio = Math.min(1, Math.max(0, Math.round((el.scrollTop / maxScroll) * 100) / 100));

    // Find topmost visible semantic anchor element
    const containerRect = el.getBoundingClientRect();
    let bestAnchor: string | null = state.uiContext.selectedWidgetId;
    const anchors = el.querySelectorAll<HTMLElement>('[data-sync-anchor]');
    for (const node of anchors) {
      const rect = node.getBoundingClientRect();
      if (rect.bottom > containerRect.top + 32) {
        bestAnchor = node.dataset.syncAnchor ?? bestAnchor;
        break;
      }
    }

    mutateField(
      'uiContext.canvasScroll',
      {
        x: Math.round(el.scrollLeft),
        y: Math.round(el.scrollTop),
        zoom: state.uiContext.canvasScroll.zoom,
        scrollRatio,
        anchorId: bestAnchor,
      },
      'ui_context',
      { debounceMs: 320 }
    );
  };

  const selectWidget = (id: string, openInspectorOnMobile = false) => {
    mutateField('uiContext.selectedWidgetId', id, 'ui_context', { debounceMs: 0 });
    if (openInspectorOnMobile) {
      mutateField('uiContext.inspectorDrawerOpen', true, 'ui_context', { debounceMs: 0 });
      mutateField('uiContext.inspectorTab', 'style', 'ui_context', { debounceMs: 0 });
    }
  };

  const startInlineEdit = (widget: WidgetItem) => {
    if (isReplayMode) return;
    setEditingWidgetId(widget.id);
    setEditingTitle(widget.title);
  };

  const commitInlineEdit = (widget: WidgetItem) => {
    const trimmed = editingTitle.trim();
    setEditingWidgetId(null);
    if (trimmed && trimmed !== widget.title) {
      mutateField(`widgets.${widget.id}.title`, trimmed, 'domain');
      mutateField(`widgets.${widget.id}.isDirty`, true, 'domain');
    }
  };

  // BUG 2 FIX: Soft-tombstone deletion instead of key removal
  const deleteWidget = (widget: WidgetItem) => {
    if (isReplayMode) return;
    mutateField(`widgets.${widget.id}.deleted`, true, 'domain');
    if (selectedId === widget.id) {
      mutateField('uiContext.selectedWidgetId', null, 'ui_context', { debounceMs: 0 });
    }
  };

  const nudgeWidget = (widget: WidgetItem, dx: number, dy: number) => {
    const nextX = Math.max(0, Math.min(12, widget.x + dx));
    const nextY = Math.max(0, Math.min(20, widget.y + dy));
    mutateField(`widgets.${widget.id}.x`, nextX, 'domain');
    mutateField(`widgets.${widget.id}.y`, nextY, 'domain');
    mutateField(`widgets.${widget.id}.isDirty`, true, 'domain');
  };

  const handleDropSwap = (targetWidget: WidgetItem) => {
    const sourceId = draggedWidgetId.current;
    draggedWidgetId.current = null;
    if (!sourceId || sourceId === targetWidget.id) return;
    const sourceWidget = state.widgets[sourceId];
    if (!sourceWidget) return;

    mutateField(`widgets.${sourceWidget.id}.x`, targetWidget.x, 'domain');
    mutateField(`widgets.${sourceWidget.id}.y`, targetWidget.y, 'domain');
    mutateField(`widgets.${sourceWidget.id}.isDirty`, true, 'domain');

    mutateField(`widgets.${targetWidget.id}.x`, sourceWidget.x, 'domain');
    mutateField(`widgets.${targetWidget.id}.y`, sourceWidget.y, 'domain');
    mutateField(`widgets.${targetWidget.id}.isDirty`, true, 'domain');
  };

  const downloadExportArtifact = () => {
    const json = exportSandboxDraftJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(exportJob?.reportTitle || 'statesync-report').toLowerCase().replace(/\s+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main
      id="statesync-canvas-scroll"
      ref={scrollRef}
      onScroll={handleScroll}
      className="bg-dot-grid flex-1 px-3 pt-5 pb-24 sm:px-6 lg:overflow-y-auto"
    >
      {/* Mid-Flight Resumable Backend Export Job Strip */}
      {exportJob && (
        <div className="mx-auto mb-5 max-w-6xl rounded-xl border border-indigo-200 bg-white p-3.5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              {exportJob.status === 'running' ? (
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              )}
              <div>
                <p className="text-xs font-semibold text-slate-900">
                  Server Export Job ({exportJob.jobId}) · {exportJob.reportTitle}
                </p>
                <p className="text-[11px] text-slate-500">
                  {exportJob.stageLabel} · Started on {exportJob.startedBy}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold tabular-nums text-indigo-700">
                {exportJob.progress}%
              </span>
              {exportJob.status === 'completed' && (
                <button
                  type="button"
                  onClick={downloadExportArtifact}
                  className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-medium text-white hover:bg-emerald-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => mutateField('pendingActions.exportJob', null, 'pending_action')}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              style={{ width: `${exportJob.progress}%` }}
              className={`h-full rounded-full transition-all duration-500 ${
                exportJob.status === 'completed' ? 'bg-emerald-500' : 'bg-indigo-600'
              }`}
            />
          </div>
        </div>
      )}

      {/* Render 2nd Platform Module when switched */}
      {activeModule === 'incident' ? (
        <IncidentReviewModule />
      ) : (
        <div className="mx-auto max-w-6xl space-y-6">
          {/* Active Formula Scratchpad Card */}
          <div
            data-sync-anchor="formula-bar"
            className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200/90 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:px-5"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Activity className="h-3.5 w-3.5 text-indigo-600" />
                <span>Unsaved Formula Scratchpad</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  mutateField('uiContext.inspectorDrawerOpen', true, 'ui_context', {
                    debounceMs: 0,
                  });
                  mutateField('uiContext.inspectorTab', 'formula', 'ui_context', { debounceMs: 0 });
                }}
                className="mt-1 block max-w-full truncate text-left font-mono text-sm font-medium text-indigo-700 hover:underline"
                title="Click to edit formula in Inspector"
              >
                {state.calculations.draftFormula || '(click to enter formula)'}
              </button>
            </div>
            <div className="border-t border-slate-100 pt-2 sm:border-t-0 sm:pt-0 sm:text-right">
              <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Evaluated Preview
              </span>
              <div className="font-mono text-xl font-bold tabular-nums text-slate-900">
                {state.calculations.formulaError ? (
                  <span className="font-sans text-xs font-medium text-rose-600">
                    {state.calculations.formulaError}
                  </span>
                ) : state.calculations.computedPreview !== null ? (
                  `$${state.calculations.computedPreview.toLocaleString()}`
                ) : (
                  '—'
                )}
              </div>
            </div>
          </div>

          {/* Sub-Tab: Temporary Filters */}
          {activeTab === 'data' && (
            <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-semibold text-slate-900">Unsaved Filter Scratchpad</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Temporary filter adjustments recalculate your KPI preview and sync live across
                devices.
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">Region</label>
                  <select
                    value={state.calculations.activeFilters.region}
                    onChange={(e) => updateFilters({ region: e.target.value })}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="ALL">All Regions (Global)</option>
                    <option value="NA">North America</option>
                    <option value="EMEA">EMEA</option>
                    <option value="APAC">APAC</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Date Window
                  </label>
                  <select
                    value={state.calculations.activeFilters.dateRange}
                    onChange={(e) => updateFilters({ dateRange: e.target.value })}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="LAST_7_DAYS">Last 7 Days</option>
                    <option value="LAST_30_DAYS">Last 30 Days</option>
                    <option value="LAST_90_DAYS">Last 90 Days</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium tabular-nums text-slate-700">
                    Min Order: ${state.calculations.activeFilters.minAmount}
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={5000}
                    step={250}
                    value={state.calculations.activeFilters.minAmount}
                    onChange={(e) => updateFilters({ minAmount: Number(e.target.value) })}
                    className="mt-2.5 w-full accent-indigo-600"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Sub-Tab: Sync Health */}
          {activeTab === 'alerts' && (
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-slate-500">Crash Recovery</p>
                <p className="mt-1 font-mono text-xl font-bold text-emerald-600">IndexedDB</p>
                <p className="mt-1 text-xs text-slate-400">Instant cold-boot + sendBeacon flush</p>
              </div>
              <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-slate-500">Semantic Viewport Anchor</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-indigo-600">
                  {state.uiContext.canvasScroll.anchorId || 'top'} ·{' '}
                  {Math.round((state.uiContext.canvasScroll.scrollRatio ?? 0) * 100)}%
                </p>
                <p className="mt-1 text-xs text-slate-400">Screen-size independent scroll sync</p>
              </div>
              <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-slate-500">Outbox Buffer</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900">
                  {outbox.length}
                </p>
                <p className="mt-1 text-xs text-slate-400">HLC-stamped idempotent deltas</p>
              </div>
            </div>
          )}

          {/* Stage 4: Publish Readiness Gate */}
          {currentStage === 4 && (
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/80 p-4 backdrop-blur-xs sm:flex-row sm:items-center sm:px-5">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Stage 4: Publication Readiness
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Requires Admin role, zero unresolved conflicts, and an empty offline outbox.
                </p>
              </div>
              <button
                type="button"
                disabled={liveRole !== 'admin' || conflicts.length > 0 || outbox.length > 0}
                onClick={() => {
                  widgets.forEach((w) => {
                    if (w.isDirty) mutateField(`widgets.${w.id}.isDirty`, false, 'domain');
                  });
                  mutateField('workflow.completedStages', [1, 2, 3, 4], 'domain');
                }}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
              >
                {liveRole !== 'admin' ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                <span>{liveRole !== 'admin' ? 'Admin Role Required' : 'Publish Snapshot'}</span>
              </button>
            </div>
          )}

          {/* Interactive Widget Grid */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider tabular-nums text-slate-500">
                Dashboard Widgets ({widgets.length})
              </h2>
              <span className="hidden text-xs text-slate-400 sm:inline">
                Drag handle to swap · Double-click title to rename
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {widgets.map((widget) => {
                const isSelected = selectedId === widget.id;
                const isHighlighted = highlightedFieldPath?.startsWith(`widgets.${widget.id}`);
                const isEditing = editingWidgetId === widget.id;

                return (
                  <div
                    key={widget.id}
                    data-sync-anchor={widget.id}
                    draggable={!isEditing}
                    onDragStart={() => {
                      draggedWidgetId.current = widget.id;
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropSwap(widget)}
                    onClick={() => selectWidget(widget.id)}
                    className={`group relative cursor-pointer rounded-xl border bg-white p-5 transition-all ${
                      isHighlighted
                        ? 'border-indigo-500 shadow-md ring-2 ring-indigo-300/80'
                        : isSelected
                          ? 'border-indigo-500 shadow-sm ring-1 ring-indigo-500/20'
                          : 'border-slate-200/90 shadow-xs hover:border-slate-300 hover:shadow-sm'
                    }`}
                  >
                    {isHighlighted && resumeSourceDevice && (
                      <span className="animate-toast-in absolute -top-2.5 right-3 inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                        Updated by {resumeSourceDevice}
                      </span>
                    )}

                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        <GripVertical
                          className="h-4 w-4 shrink-0 cursor-grab text-slate-300 transition group-hover:text-slate-400 active:cursor-grabbing"
                          aria-hidden="true"
                        />
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-indigo-600">
                          {widget.type === 'line_chart' ? (
                            <TrendingUp className="h-3.5 w-3.5" />
                          ) : widget.type === 'table' ? (
                            <Table2 className="h-3.5 w-3.5" />
                          ) : (
                            <BarChart3 className="h-3.5 w-3.5" />
                          )}
                        </div>

                        {isEditing ? (
                          <div
                            className="flex min-w-0 flex-1 items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              autoFocus
                              type="text"
                              value={editingTitle}
                              onChange={(e) => setEditingTitle(e.target.value)}
                              onBlur={() => commitInlineEdit(widget)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitInlineEdit(widget);
                                if (e.key === 'Escape') setEditingWidgetId(null);
                              }}
                              className="w-full rounded-md border border-indigo-400 bg-white px-2 py-0.5 text-sm font-semibold text-slate-900 focus:outline-none"
                            />
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => commitInlineEdit(widget)}
                              className="rounded-md bg-indigo-600 p-1 text-white"
                            >
                              <Check className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <h3
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              startInlineEdit(widget);
                            }}
                            title="Double-click to rename inline"
                            className="truncate text-sm font-semibold text-slate-900"
                          >
                            {widget.title}
                          </h3>
                        )}
                      </div>

                      {widget.isDirty && (
                        <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200">
                          Unsaved
                        </span>
                      )}
                    </div>

                    <div className="mt-4 flex items-baseline gap-2.5">
                      <span className="text-2xl font-bold tracking-tight tabular-nums text-slate-900">
                        {widget.value}
                      </span>
                      <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 font-mono text-xs font-medium tabular-nums text-emerald-700">
                        {widget.delta}
                      </span>
                    </div>

                    <MiniChartVisual widget={widget} />

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      <span className="font-mono text-[11px] tabular-nums text-slate-400">
                        pos({widget.x}, {widget.y})
                      </span>

                      <div
                        className={`flex items-center gap-1 transition-opacity ${
                          isSelected
                            ? 'opacity-100'
                            : 'opacity-100 lg:opacity-0 lg:group-hover:opacity-100'
                        }`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => startInlineEdit(widget)}
                          title="Rename widget"
                          className="rounded-md border border-slate-200 bg-white p-1 text-slate-500 hover:border-indigo-300 hover:text-indigo-600"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => selectWidget(widget.id, true)}
                          title="Edit widget in Inspector"
                          className="rounded-md border border-slate-200 bg-slate-50 p-1 text-slate-600 hover:bg-slate-100 lg:hidden"
                        >
                          <SlidersHorizontal className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => nudgeWidget(widget, -1, 0)}
                          title="Move Left"
                          className="rounded-md border border-slate-200 bg-white p-1 text-slate-500 hover:border-indigo-300 hover:text-indigo-600"
                        >
                          <ArrowLeft className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => nudgeWidget(widget, 1, 0)}
                          title="Move Right"
                          className="rounded-md border border-slate-200 bg-white p-1 text-slate-500 hover:border-indigo-300 hover:text-indigo-600"
                        >
                          <ArrowRight className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => nudgeWidget(widget, 0, -1)}
                          title="Move Up"
                          className="rounded-md border border-slate-200 bg-white p-1 text-slate-500 hover:border-indigo-300 hover:text-indigo-600"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => nudgeWidget(widget, 0, 1)}
                          title="Move Down"
                          className="rounded-md border border-slate-200 bg-white p-1 text-slate-500 hover:border-indigo-300 hover:text-indigo-600"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        {widgets.length > 1 && (
                          <button
                            type="button"
                            onClick={() => deleteWidget(widget)}
                            title="Delete widget (tombstone safe)"
                            className="rounded-md border border-slate-200 bg-white p-1 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Connected Metric Lineage */}
          <section
            data-sync-anchor="lineage-section"
            className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Connected Metric Lineage
              </h3>
              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                Anchor: {state.uiContext.canvasScroll.anchorId || 'top'} ·{' '}
                {Math.round((state.uiContext.canvasScroll.scrollRatio ?? 0) * 100)}%
              </span>
            </div>
            <div className="mt-3 divide-y divide-slate-100 text-xs">
              {[
                ['net_revenue', 'Analytics Warehouse · fact_orders_daily', 'Synced'],
                ['conversion_rate', 'Clickstream Pipeline · checkout_events', 'Synced'],
                ['churn_risk', 'Retention Model · enterprise_accounts', 'Synced'],
                ['refunds', 'Payment Ledger · settlement_adjustments', 'Synced'],
              ].map(([metric, source, status]) => (
                <div
                  key={metric}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-medium text-indigo-700">{metric}</span>
                    <span className="ml-2 text-slate-500">{source}</span>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                    {status}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}