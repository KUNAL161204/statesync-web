import { useState } from 'react';
import { CheckCircle2, FileSpreadsheet, Loader2, Plus, Rocket, X } from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';

export function PartialActionModal() {
  const { state, mutateField, addNewWidget, startBackendExportJob } = useWorkspaceStore();
  const { activeModal, modalStep, draftPayload, exportJob } = state.pendingActions;

  const [newWidgetTitle, setNewWidgetTitle] = useState('');
  const [newWidgetType, setNewWidgetType] = useState<'kpi' | 'line_chart' | 'bar_chart' | 'table'>(
    'kpi'
  );

  if (!activeModal) return null;

  const closeModal = () => {
    mutateField('pendingActions.activeModal', null, 'pending_action');
  };

  if (activeModal === 'ADD_WIDGET') {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs">
        <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Plus className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900">Add Dashboard Widget</h3>
            </div>
            <button
              type="button"
              onClick={closeModal}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Widget Title</label>
              <input
                type="text"
                value={newWidgetTitle}
                onChange={(e) => setNewWidgetTitle(e.target.value)}
                placeholder="e.g., Q4 Net Retention"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Chart Type</label>
              <select
                value={newWidgetType}
                onChange={(e) =>
                  setNewWidgetType(e.target.value as 'kpi' | 'line_chart' | 'bar_chart' | 'table')
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                <option value="kpi">KPI Card</option>
                <option value="line_chart">Line Chart</option>
                <option value="bar_chart">Bar Chart</option>
                <option value="table">Table</option>
              </select>
            </div>
          </div>

          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={closeModal}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                addNewWidget(newWidgetTitle, newWidgetType);
                setNewWidgetTitle('');
                closeModal();
              }}
              className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Create Widget
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <FileSpreadsheet className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Resumable Export Wizard · Step {modalStep} of 3
              </h3>
              <p className="text-[11px] text-slate-500">
                Both draft inputs and the running server job survive crashes and device switches.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeModal}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {[1, 2, 3].map((step) => (
            <div
              key={step}
              className={`h-1.5 rounded-full transition-colors ${
                step <= modalStep ? 'bg-indigo-600' : 'bg-slate-200'
              }`}
            />
          ))}
        </div>

        <div className="mt-4 space-y-3">
          {modalStep === 1 && (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Report Title
                </label>
                <input
                  type="text"
                  value={draftPayload.reportTitle}
                  onChange={(e) =>
                    mutateField(
                      'pendingActions.draftPayload.reportTitle',
                      e.target.value,
                      'pending_action',
                      { debounceMs: 250 }
                    )
                  }
                  placeholder="e.g., Q4 Board Executive Deck"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Export Format
                </label>
                <select
                  value={draftPayload.format}
                  onChange={(e) =>
                    mutateField(
                      'pendingActions.draftPayload.format',
                      e.target.value,
                      'pending_action'
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="PDF">Executive PDF Report</option>
                  <option value="XLSX">Excel Workbook (.xlsx)</option>
                  <option value="CSV">Raw CSV Metrics</option>
                </select>
              </div>
            </>
          )}

          {modalStep === 2 && (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Recipient Email (try closing browser mid-typing)
                </label>
                <input
                  type="email"
                  value={draftPayload.recipientEmail}
                  onChange={(e) =>
                    mutateField(
                      'pendingActions.draftPayload.recipientEmail',
                      e.target.value,
                      'pending_action',
                      { debounceMs: 250 }
                    )
                  }
                  placeholder="cfo@company.com"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={draftPayload.includeAuditTrail}
                  onChange={(e) =>
                    mutateField(
                      'pendingActions.draftPayload.includeAuditTrail',
                      e.target.checked,
                      'pending_action'
                    )
                  }
                  className="accent-indigo-600"
                />
                <span>Attach HLC State Audit Trail &amp; Formula Lineage</span>
              </label>
            </>
          )}

          {modalStep === 3 && (
            <div className="space-y-3">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs">
                <div className="flex items-center gap-2 font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>Ready for Cross-Device Resumable Export</span>
                </div>
                <dl className="mt-3 space-y-1.5 text-slate-700">
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Title:</dt>
                    <dd className="font-medium">
                      {draftPayload.reportTitle || 'Q4 Executive KPI Report'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Format:</dt>
                    <dd className="font-mono font-medium text-indigo-700">{draftPayload.format}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Recipient:</dt>
                    <dd>{draftPayload.recipientEmail || 'cfo@company.com'}</dd>
                  </div>
                </dl>
              </div>

              {exportJob && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-semibold text-indigo-900">
                      {exportJob.status === 'running' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      )}
                      {exportJob.stageLabel}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-indigo-700">
                      {exportJob.progress}%
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white">
                    <div
                      style={{ width: `${exportJob.progress}%` }}
                      className="h-full rounded-full bg-indigo-600 transition-all duration-500"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3">
          <button
            type="button"
            disabled={modalStep <= 1}
            onClick={() =>
              mutateField('pendingActions.modalStep', Math.max(1, modalStep - 1), 'pending_action')
            }
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Back
          </button>

          {modalStep < 3 ? (
            <button
              type="button"
              onClick={() =>
                mutateField('pendingActions.modalStep', Math.min(3, modalStep + 1), 'pending_action')
              }
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Continue to Step {modalStep + 1}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                void startBackendExportJob();
                mutateField('pendingActions.activeModal', null, 'pending_action');
                mutateField('pendingActions.modalStep', 1, 'pending_action');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              <Rocket className="h-3.5 w-3.5" />
              <span>Run Resumable Server Job</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}