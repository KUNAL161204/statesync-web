import { useEffect, useState } from 'react';
import { AlertTriangle, GitMerge } from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';

function stringifyVal(v: unknown): string {
  if (v === '__TOMBSTONED__') return '[Widget deleted on remote device]';
  if (v === null || v === undefined) return '(empty)';
  if (typeof v === 'string') return v;
  return JSON.stringify(v, null, 2);
}

export function ConflictModal() {
  const { conflicts, identity, resolveConflict } = useWorkspaceStore();
  const activeConflict = conflicts[0];

  const [customMerged, setCustomMerged] = useState('');

  useEffect(() => {
    if (activeConflict) {
      setCustomMerged(stringifyVal(activeConflict.local_value));
    }
  }, [activeConflict]);

  if (!activeConflict) return null;

  const isTombstone = activeConflict.remote_value === '__TOMBSTONED__';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-rose-50 p-2 text-rose-600 ring-1 ring-rose-200">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {isTombstone
                  ? 'Edit-vs-Delete Tombstone Conflict'
                  : `3-Way Causal Conflict Detected (${conflicts.length} remaining)`}
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                {isTombstone ? (
                  <>
                    You edited{' '}
                    <code className="rounded bg-rose-50 px-1.5 py-0.5 font-mono text-rose-700">
                      {activeConflict.field_path}
                    </code>{' '}
                    offline while <strong className="text-indigo-700">{activeConflict.remote_device}</strong>{' '}
                    deleted that widget. Choose whether to restore the widget with your edit or accept the deletion.
                  </>
                ) : (
                  <>
                    Both <strong>{identity.deviceLabel}</strong> and{' '}
                    <strong className="text-indigo-700">{activeConflict.remote_device}</strong>{' '}
                    edited{' '}
                    <code className="rounded bg-rose-50 px-1.5 py-0.5 font-mono text-rose-700">
                      {activeConflict.field_path}
                    </code>{' '}
                    concurrently. Disjoint fields were already auto-merged.
                  </>
                )}
              </p>
            </div>
          </div>
          <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[10px] text-slate-500">
            HLC {activeConflict.remote_hlc}
          </span>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              1. Original Base
            </p>
            <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs text-slate-600">
              {stringifyVal(activeConflict.base_value)}
            </pre>
          </div>

          <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
              2. Your Draft ({identity.deviceLabel})
            </p>
            <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs text-slate-900">
              {stringifyVal(activeConflict.local_value)}
            </pre>
          </div>

          <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-700">
              3. Remote ({activeConflict.remote_device})
            </p>
            <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs text-slate-900">
              {stringifyVal(activeConflict.remote_value)}
            </pre>
          </div>
        </div>

        {!isTombstone && (
          <div className="mt-4">
            <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-700">
              <GitMerge className="h-3.5 w-3.5 text-emerald-600" />
              <span>Custom Merged Value (Optional)</span>
            </label>
            <input
              type="text"
              value={customMerged}
              onChange={(e) => setCustomMerged(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => void resolveConflict(activeConflict.op_id, 'accept_remote')}
            className="rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100"
          >
            {isTombstone ? 'Accept Deletion' : 'Accept Remote'}
          </button>
          <button
            type="button"
            onClick={() => void resolveConflict(activeConflict.op_id, 'keep_mine')}
            className="rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
          >
            {isTombstone ? 'Restore Widget + Keep Edit' : 'Keep My Draft'}
          </button>
          {!isTombstone && (
            <button
              type="button"
              onClick={() =>
                void resolveConflict(activeConflict.op_id, 'custom_merge', customMerged)
              }
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              Commit Custom Merge
            </button>
          )}
        </div>
      </div>
    </div>
  );
}