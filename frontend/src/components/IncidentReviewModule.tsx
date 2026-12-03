import { useEffect, useState } from 'react';
import { AlertOctagon, Check, CheckSquare, ShieldCheck } from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import { buildDefaultIncidentReview } from '../sync/patch';
import type { IncidentReviewState } from '../types/state';

export function IncidentReviewModule() {
  const { state, mutateField } = useWorkspaceStore();
  const incident: IncidentReviewState = state.incidentReview ?? buildDefaultIncidentReview();

  const [rootCause, setRootCause] = useState(incident.rootCauseDraft);
  const [mitigation, setMitigation] = useState(incident.mitigationNotes);

  useEffect(() => {
    setRootCause(incident.rootCauseDraft);
  }, [incident.rootCauseDraft]);

  useEffect(() => {
    setMitigation(incident.mitigationNotes);
  }, [incident.mitigationNotes]);

  const commitRootCause = () => {
    if (rootCause !== incident.rootCauseDraft) {
      mutateField('incidentReview.rootCauseDraft', rootCause, 'domain');
    }
  };

  const commitMitigation = () => {
    if (mitigation !== incident.mitigationNotes) {
      mutateField('incidentReview.mitigationNotes', mitigation, 'domain');
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Platform Proof Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-900">
              Second Workflow Module · Same StateSync Kernel
            </p>
            <p className="text-[11px] text-slate-600">
              Offline queuing, 3-way conflicts, RBAC drift, and Time-Travel Replay work identically across completely different apps.
            </p>
          </div>
        </div>
        <span className="rounded-md bg-white px-2 py-1 font-mono text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
          {incident.incidentId}
        </span>
      </div>

      {/* Main Postmortem Card */}
      <div
        data-sync-anchor="incident-header"
        className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600 ring-1 ring-rose-200">
              <AlertOctagon className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">{incident.title}</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Incident Postmortem &amp; Sign-Off Workspace
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={incident.severity}
              onChange={(e) => mutateField('incidentReview.severity', e.target.value, 'domain')}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900"
            >
              <option value="SEV-1">SEV-1 Critical</option>
              <option value="SEV-2">SEV-2 High</option>
              <option value="SEV-3">SEV-3 Moderate</option>
            </select>

            <select
              value={incident.status}
              onChange={(e) => mutateField('incidentReview.status', e.target.value, 'domain')}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium capitalize text-slate-900"
            >
              <option value="investigating">Investigating</option>
              <option value="mitigated">Mitigated</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>
        </div>

        {/* Unsaved Root Cause Analysis Draft */}
        <div data-sync-anchor="incident-root-cause" className="mt-4 space-y-4">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-800">
                Root Cause Analysis Draft (Synced + 3-Way Conflict Protected)
              </label>
              <button
                type="button"
                onClick={commitRootCause}
                className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-500"
              >
                <Check className="h-3 w-3" />
                <span>Sync Draft</span>
              </button>
            </div>
            <textarea
              rows={3}
              value={rootCause}
              onChange={(e) => setRootCause(e.target.value)}
              onBlur={commitRootCause}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs leading-relaxed text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-800">
                Mitigation &amp; Rollback Notes
              </label>
              <button
                type="button"
                onClick={commitMitigation}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
              >
                <Check className="h-3 w-3" />
                <span>Sync Notes</span>
              </button>
            </div>
            <textarea
              rows={2}
              value={mitigation}
              onChange={(e) => setMitigation(e.target.value)}
              onBlur={commitMitigation}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs leading-relaxed text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Operational Sign-Off Checklist */}
        <div
          data-sync-anchor="incident-checklist"
          className="mt-5 border-t border-slate-100 pt-4"
        >
          <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <CheckSquare className="h-3.5 w-3.5 text-indigo-600" />
            <span>Action &amp; Approval Checklist</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {(
              [
                ['customerImpactVerified', 'Customer Impact Verified'],
                ['rollbackTested', 'Failover / Rollback Tested'],
                ['postmortemSignedOff', 'Engineering Sign-Off'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700 transition hover:border-indigo-300"
              >
                <input
                  type="checkbox"
                  checked={incident.checklist[key]}
                  onChange={(e) =>
                    mutateField(`incidentReview.checklist.${key}`, e.target.checked, 'domain')
                  }
                  className="accent-indigo-600"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}