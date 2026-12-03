import {
  AlertOctagon,
  CheckCircle2,
  Filter,
  LayoutGrid,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import type { OperationalState, WorkspaceModule } from '../types/state';

const STAGES: Array<{
  id: 1 | 2 | 3 | 4;
  label: string;
  route: OperationalState['navigation']['activeRoute'];
}> = [
  { id: 1, label: 'Data Source', route: '/builder' },
  { id: 2, label: 'Layout', route: '/builder' },
  { id: 3, label: 'KPI Formulas', route: '/formulas' },
  { id: 4, label: 'Publish', route: '/publish' },
];

const TABS: Array<{
  id: OperationalState['navigation']['activeTab'];
  label: string;
}> = [
  { id: 'canvas', label: 'Canvas' },
  { id: 'data', label: 'Filters' },
  { id: 'alerts', label: 'Health' },
];

export function WorkflowStepper() {
  const { state, mutateField } = useWorkspaceStore();
  const activeModule: WorkspaceModule = state.navigation.activeModule ?? 'dashboard';
  const currentStage = state.workflow.currentStage;
  const completedStages = state.workflow.completedStages;
  const activeTab = state.navigation.activeTab;
  const inspectorOpen = state.uiContext.inspectorDrawerOpen;

  const switchModule = (mod: WorkspaceModule) => {
    mutateField('navigation.activeModule', mod, 'ui_context', { debounceMs: 0 });
  };

  const selectStage = (stage: (typeof STAGES)[number]) => {
    const completed = Array.from(
      new Set([...completedStages, ...Array.from({ length: stage.id - 1 }, (_, i) => i + 1)])
    );
    mutateField('workflow.currentStage', stage.id, 'domain');
    mutateField('workflow.completedStages', completed, 'domain');
    mutateField('navigation.activeRoute', stage.route, 'ui_context', { debounceMs: 0 });
    if (stage.id === 3) {
      mutateField('uiContext.inspectorDrawerOpen', true, 'ui_context', { debounceMs: 0 });
      mutateField('uiContext.inspectorTab', 'formula', 'ui_context', { debounceMs: 0 });
    }
  };

  return (
    <div className="border-b border-slate-200 bg-white px-3 py-2 sm:px-5">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: Platform Module Switcher + Workflow Stages */}
        <div className="no-scrollbar flex items-center gap-3 overflow-x-auto pb-0.5 lg:pb-0">
          {/* 2-App Platform Switcher */}
          <div className="inline-flex shrink-0 rounded-lg bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => switchModule('dashboard')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                activeModule === 'dashboard'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>BI Studio</span>
            </button>
            <button
              type="button"
              onClick={() => switchModule('incident')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                activeModule === 'incident'
                  ? 'bg-white text-rose-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <AlertOctagon className="h-3.5 w-3.5" />
              <span>Incident Review</span>
            </button>
          </div>

          {activeModule === 'dashboard' && (
            <nav aria-label="Dashboard workflow stages" className="flex shrink-0 items-center gap-1.5">
              <span className="text-slate-200">|</span>
              {STAGES.map((stage, idx) => {
                const isActive = currentStage === stage.id;
                const isDone = completedStages.includes(stage.id) && stage.id < currentStage;
                return (
                  <div key={stage.id} className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => selectStage(stage)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                        isActive
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                          : isDone
                            ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-50'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {isDone ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <span
                          className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-semibold ${
                            isActive
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {stage.id}
                        </span>
                      )}
                      <span>{stage.label}</span>
                    </button>
                    {idx < STAGES.length - 1 && <span className="text-xs text-slate-300">/</span>}
                  </div>
                );
              })}
            </nav>
          )}
        </div>

        {/* Right: Sub-Tabs & Inspector Drawer Toggle */}
        <div className="flex items-center justify-between gap-2 lg:justify-end">
          {activeModule === 'dashboard' && (
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
              {TABS.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() =>
                      mutateField('navigation.activeTab', tab.id, 'ui_context', { debounceMs: 0 })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.id === 'canvas' && <LayoutGrid className="h-3 w-3" />}
                    {tab.id === 'data' && <Filter className="h-3 w-3" />}
                    {tab.id === 'alerts' && <Sparkles className="h-3 w-3" />}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={() =>
              mutateField('uiContext.inspectorDrawerOpen', !inspectorOpen, 'ui_context', {
                debounceMs: 0,
              })
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              inspectorOpen
                ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>{inspectorOpen ? 'Hide Inspector' : 'Inspector'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}