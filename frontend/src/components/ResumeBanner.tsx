import {
  CalendarClock,
  Clock,
  Download,
  Gauge,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';

function formatRelativeTime(iso: string): string {
  if (!iso) return 'just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 15) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export function ResumeBanner() {
  const {
    resumeBannerVisible,
    resumeSummary,
    resumeSourceDevice,
    resumeTimestamp,
    permissionDriftActive,
    permissionDriftMessage,
    outbox,
    metrics,
    dismissResumeBanner,
    jumpToRestoredContext,
    discardLocalSandboxChanges,
    exportSandboxDraftJson,
  } = useWorkspaceStore();

  const handleDownloadSandbox = () => {
    const json = exportSandboxDraftJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `statesync-recovery-sandbox-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!resumeBannerVisible && !permissionDriftActive) return null;

  return (
    <div className="space-y-2 px-3 pt-3 sm:px-5">
      {resumeBannerVisible && resumeSummary && (
        <div
          className={`flex flex-col justify-between gap-3 rounded-xl border px-4 py-3 shadow-xs sm:flex-row sm:items-center ${
            metrics.isSevenDayReturn
              ? 'border-purple-200 bg-purple-50/70'
              : 'border-indigo-200 bg-indigo-50/70'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                metrics.isSevenDayReturn
                  ? 'bg-purple-100 text-purple-700'
                  : 'bg-indigo-100 text-indigo-700'
              }`}
            >
              {metrics.isSevenDayReturn ? (
                <CalendarClock className="h-4 w-4" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-900">
                <span>
                  {metrics.isSevenDayReturn
                    ? 'Welcome Back After 7 Days — Cold Cache Restored'
                    : 'Exact Working Context Reconstructed'}
                </span>
                {resumeSourceDevice && (
                  <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-indigo-700 ring-1 ring-indigo-200/80">
                    {resumeSourceDevice}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 text-[11px] font-normal text-slate-500">
                  <Clock className="h-3 w-3" />
                  {formatRelativeTime(resumeTimestamp)}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">{resumeSummary}</p>

              <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                {metrics.coldBootMs !== null && !metrics.isSevenDayReturn && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-emerald-700 ring-1 ring-emerald-200">
                    <Gauge className="h-3 w-3" />
                    Cold Boot: {metrics.coldBootMs} ms
                  </span>
                )}
                {metrics.checkpointHydrateMs !== null && (
                  <span className="rounded-md bg-white px-2 py-0.5 text-indigo-700 ring-1 ring-indigo-200">
                    Checkpoint Sync: {metrics.checkpointHydrateMs} ms
                  </span>
                )}
                {metrics.lastDeltaBytes > 0 && (
                  <span className="rounded-md bg-white px-2 py-0.5 text-slate-600 ring-1 ring-slate-200">
                    Delta: {metrics.lastDeltaBytes} B ({metrics.bandwidthSavedPct}% saved)
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={jumpToRestoredContext}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-500 sm:flex-none"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>Resume Here</span>
            </button>
            <button
              type="button"
              onClick={dismissResumeBanner}
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white hover:text-slate-800"
              aria-label="Dismiss resume banner"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {permissionDriftActive && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 shadow-xs sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="text-xs font-semibold text-amber-900">
                Local Recovery Sandbox Active — Permission Drift Detected
              </p>
              <p className="mt-0.5 text-xs text-amber-800">
                {permissionDriftMessage ||
                  `Your workspace role changed to Viewer while offline. ${outbox.length} unsaved edit(s) are safely preserved locally.`}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadSandbox}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 transition hover:bg-amber-100"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={() => void discardLocalSandboxChanges()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-rose-300 hover:text-rose-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Discard</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}