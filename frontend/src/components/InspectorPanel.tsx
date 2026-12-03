import { useEffect, useState } from 'react';
import { Calculator, Check, Shield, Sliders, X } from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import type { Role, WidgetItem } from '../types/state';

const FORMULA_PRESETS = [
  { label: 'Conservative (85%)', expr: 'SUM(revenue) * 0.85 - refunds' },
  { label: 'Laptop Draft (90%)', expr: 'SUM(revenue) * 0.90 - refunds' },
  { label: 'Tablet Draft (80%)', expr: 'SUM(revenue) * 0.80 - refunds' },
  { label: 'Net Margin', expr: 'SUM(revenue) - cost - refunds' },
];

export function InspectorPanel() {
  const { state, liveRole, mutateField, updateFormula, setDemoRole } = useWorkspaceStore();

  const selectedId = state.uiContext.selectedWidgetId;
  const selectedWidget: WidgetItem | undefined = selectedId ? state.widgets[selectedId] : undefined;
  const activeTab = state.uiContext.inspectorTab;

  const [localFormula, setLocalFormula] = useState(state.calculations.draftFormula);
  const [localTitle, setLocalTitle] = useState(selectedWidget?.title ?? '');

  useEffect(() => {
    setLocalFormula(state.calculations.draftFormula);
  }, [state.calculations.draftFormula]);

  useEffect(() => {
    setLocalTitle(selectedWidget?.title ?? '');
  }, [selectedWidget?.id, selectedWidget?.title]);

  if (!state.uiContext.inspectorDrawerOpen) {
    return null;
  }

  const closeInspector = () => {
    mutateField('uiContext.inspectorDrawerOpen', false, 'ui_context', { debounceMs: 0 });
  };

  const commitFormula = (expr: string) => {
    setLocalFormula(expr);
    if (expr !== state.calculations.draftFormula) {
      updateFormula(expr);
    }
  };

  const commitWidgetTitle = () => {
    if (!selectedWidget) return;
    const trimmed = localTitle.trim();
    if (trimmed && trimmed !== selectedWidget.title) {
      mutateField(`widgets.${selectedWidget.id}.title`, trimmed, 'domain');
      mutateField(`widgets.${selectedWidget.id}.isDirty`, true, 'domain');
    }
  };

  return (
    <>
      {/* Mobile Backdrop */}
      <div
        onClick={closeInspector}
        className="fixed inset-0 z-40 bg-slate-900/35 backdrop-blur-[1px] lg:hidden"
      />

      <aside className="fixed inset-y-0 right-0 z-50 flex w-[90vw] max-w-[340px] flex-col border-l border-slate-200 bg-white shadow-xl lg:static lg:z-auto lg:w-[340px] lg:shadow-none">
        {/* Drawer Header + Tabs */}
        <div className="border-b border-slate-200 p-3">
          <div className="mb-2.5 flex items-center justify-between lg:hidden">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Inspector
            </span>
            <button
              type="button"
              onClick={closeInspector}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                { id: 'formula', label: 'Formula', icon: Calculator },
                { id: 'style', label: 'Widget', icon: Sliders },
                { id: 'permissions', label: 'RBAC', icon: Shield },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() =>
                    mutateField('uiContext.inspectorTab', tab.id, 'ui_context', { debounceMs: 0 })
                  }
                  className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Inspector Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-4">
          {/* TAB 1: Formula Scratchpad */}
          {activeTab === 'formula' && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-900">
                  KPI Formula Scratchpad
                </label>
                <p className="mt-0.5 text-xs text-slate-500">
                  Edit concurrently on two offline devices to test 3-way conflict resolution.
                </p>
                <textarea
                  rows={3}
                  value={localFormula}
                  onChange={(e) => setLocalFormula(e.target.value)}
                  onBlur={() => commitFormula(localFormula)}
                  className="mt-2.5 w-full rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                  placeholder="SUM(revenue) * 0.85 - refunds"
                />
                <button
                  type="button"
                  onClick={() => commitFormula(localFormula)}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Apply Formula</span>
                </button>
              </div>

              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Quick Demo Presets
                </p>
                <div className="space-y-1.5">
                  {FORMULA_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => commitFormula(preset.expr)}
                      className="flex w-full flex-col gap-0.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40"
                    >
                      <span className="text-xs font-medium text-slate-800">{preset.label}</span>
                      <span className="font-mono text-[11px] text-indigo-600">{preset.expr}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Widget Style */}
          {activeTab === 'style' && (
            <div className="space-y-4">
              {selectedWidget ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">Selected Widget</span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                      {selectedWidget.id}
                    </span>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Title</label>
                    <input
                      type="text"
                      value={localTitle}
                      onChange={(e) => setLocalTitle(e.target.value)}
                      onBlur={commitWidgetTitle}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitWidgetTitle();
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={commitWidgetTitle}
                      className="mt-2 w-full rounded-lg border border-indigo-200 bg-indigo-50 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                    >
                      Save Title
                    </button>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Chart Type
                    </label>
                    <select
                      value={selectedWidget.type}
                      onChange={(e) => {
                        mutateField(`widgets.${selectedWidget.id}.type`, e.target.value, 'domain');
                        mutateField(`widgets.${selectedWidget.id}.isDirty`, true, 'domain');
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="kpi">KPI Metric Card</option>
                      <option value="line_chart">Line Trend Chart</option>
                      <option value="bar_chart">Bar Distribution Chart</option>
                      <option value="table">Summary Table</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-600">
                    <div>Grid X: {selectedWidget.x}</div>
                    <div>Grid Y: {selectedWidget.y}</div>
                    <div>Width: {selectedWidget.w} cols</div>
                    <div>State: {selectedWidget.isDirty ? 'Unsaved' : 'Clean'}</div>
                  </div>
                </>
              ) : (
                <p className="text-xs text-slate-500">Tap a widget on the canvas to edit it.</p>
              )}
            </div>
          )}

          {/* TAB 3: Live RBAC */}
          {activeTab === 'permissions' && (
            <div className="space-y-4">
              <div>
                <p className="text-xs font-semibold text-slate-900">Live Server RBAC Policy</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Switch to <strong>Viewer</strong> while another device edits offline, then
                  reconnect it to demonstrate Permission Drift protection.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(['admin', 'editor', 'viewer'] as Role[]).map((role) => {
                  const active = liveRole === role;
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => void setDemoRole(role)}
                      className={`rounded-lg border py-2 text-xs font-semibold capitalize transition ${
                        active
                          ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {role}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Edit Layout &amp; Formulas</span>
                  <span
                    className={
                      liveRole !== 'viewer'
                        ? 'font-medium text-emerald-700'
                        : 'font-medium text-rose-600'
                    }
                  >
                    {liveRole !== 'viewer' ? 'Allowed' : 'Sandbox Only'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Publish Dashboard</span>
                  <span
                    className={
                      liveRole === 'admin'
                        ? 'font-medium text-emerald-700'
                        : 'font-medium text-amber-700'
                    }
                  >
                    {liveRole === 'admin' ? 'Allowed' : 'Admin Only'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">UI Context Sync</span>
                  <span className="font-medium text-emerald-700">Always Allowed</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}