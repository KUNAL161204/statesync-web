import { useEffect, useState } from 'react';
import {
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Database,
  History,
  Pause,
  Play,
  RefreshCw,
  SkipBack,
  SkipForward,
  Terminal,
  Wifi,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';

export function ChaosInspector() {
  const [expanded, setExpanded] = useState(false);
  const [isPlayingReplay, setIsPlayingReplay] = useState(false);

  const {
    currentHlc,
    currentSeq,
    stateHash,
    isSimulatedOffline,
    outbox,
    telemetry,
    metrics,
    isReplayMode,
    replayLoading,
    replayOps,
    replayCursor,
    toggleSimulatedOffline,
    simulateSevenDayReturn,
    flushOutbox,
    enterReplayMode,
    scrubReplay,
    exitReplayMode,
  } = useWorkspaceStore();

  useEffect(() => {
    if (!isReplayMode || !isPlayingReplay) return;
    if (replayCursor >= replayOps.length) {
      setIsPlayingReplay(false);
      return;
    }
    const timer = window.setTimeout(() => {
      scrubReplay(replayCursor + 1);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [isReplayMode, isPlayingReplay, replayCursor, replayOps.length, scrubReplay]);

  const handleTogglePlay = () => {
    if (replayCursor >= replayOps.length) {
      scrubReplay(0);
      setIsPlayingReplay(true);
    } else {
      setIsPlayingReplay((v) => !v);
    }
  };

  const handleExitReplay = () => {
    setIsPlayingReplay(false);
    exitReplayMode();
  };

  const activeReplayOp = replayCursor > 0 ? replayOps[replayCursor - 1] : null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-40 flex flex-col items-center px-3">
      {/* Elevated Time-Travel Replay Drawer */}
      {isReplayMode && (
        <div className="animate-toast-in pointer-events-auto mb-2 w-full max-w-3xl rounded-2xl border border-purple-200 bg-white/95 p-3 shadow-xl shadow-slate-900/10 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-purple-600" />
              <span className="text-xs font-semibold text-slate-900">Time-Travel Replay</span>
              <span className="rounded-md bg-purple-50 px-2 py-0.5 font-mono text-[11px] tabular-nums text-purple-700 ring-1 ring-purple-200">
                {replayCursor} / {replayOps.length}
              </span>
            </div>

            <div className="flex min-w-[200px] flex-1 items-center gap-2 sm:max-w-md">
              <button
                type="button"
                onClick={() => {
                  setIsPlayingReplay(false);
                  scrubReplay(0);
                }}
                className="rounded-md border border-slate-200 bg-white p-1 text-slate-600 hover:text-purple-700"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleTogglePlay}
                disabled={replayOps.length === 0}
                className="inline-flex h-7 items-center gap-1 rounded-lg bg-purple-600 px-2.5 text-xs font-semibold text-white hover:bg-purple-500 disabled:opacity-40"
              >
                {isPlayingReplay ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    <span>Play</span>
                  </>
                )}
              </button>
              <input
                type="range"
                min={0}
                max={replayOps.length}
                value={replayCursor}
                onChange={(e) => {
                  setIsPlayingReplay(false);
                  scrubReplay(Number(e.target.value));
                }}
                className="flex-1 accent-purple-600"
              />
              <button
                type="button"
                onClick={() => {
                  setIsPlayingReplay(false);
                  scrubReplay(replayOps.length);
                }}
                className="rounded-md border border-slate-200 bg-white p-1 text-slate-600 hover:text-purple-700"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleExitReplay}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <X className="h-3.5 w-3.5" />
              <span>Exit</span>
            </button>
          </div>

          <div className="mt-2 truncate rounded-lg bg-slate-50 px-3 py-1.5 font-mono text-[11px] text-slate-700 ring-1 ring-slate-200/70">
            {activeReplayOp ? (
              <>
                <span className="font-semibold text-purple-700">seq #{activeReplayOp.seq}</span>
                <span className="mx-1.5 text-slate-300">•</span>
                <span className="text-indigo-700">{activeReplayOp.device_label}</span>
                <span className="mx-1.5 text-slate-300">→</span>
                <span className="font-medium text-slate-900">{activeReplayOp.field_path}</span>
                <span className="ml-1.5 text-slate-500">
                  = {JSON.stringify(activeReplayOp.new_value)}
                </span>
              </>
            ) : (
              <span className="text-slate-500">
                seq #0 · Initial Clean Seed — press Play or drag slider to watch reconstruction.
              </span>
            )}
          </div>
        </div>
      )}

      {/* Expandable Floating Telemetry Overlay */}
      {expanded && (
        <div className="animate-toast-in pointer-events-auto mb-2 grid w-full max-w-4xl gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3.5 shadow-2xl shadow-slate-900/10 backdrop-blur lg:grid-cols-2">
          {/* IndexedDB Outbox */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-slate-800">
                <Database className="h-3.5 w-3.5 text-amber-600" />
                IndexedDB Outbox ({outbox.length})
              </span>
              <span className="font-mono text-[10px] tabular-nums text-slate-500">
                {metrics.coldBootMs !== null ? `boot:${metrics.coldBootMs}ms · ` : ''}
                seq #{currentSeq} · {stateHash}
              </span>
            </div>

            {outbox.length === 0 ? (
              <p className="py-5 text-center font-mono text-[11px] text-slate-400">
                Outbox empty — all local deltas acknowledged.
              </p>
            ) : (
              <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                {outbox.map((op) => (
                  <div
                    key={op.op_id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-amber-50 px-2.5 py-1.5 font-mono text-[11px] ring-1 ring-amber-200/80"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-medium text-amber-900">{op.field_path}</span>
                      <span className="ml-2 text-slate-600">= {JSON.stringify(op.new_value)}</span>
                    </div>
                    <span className="shrink-0 text-[10px] text-slate-400">
                      {op.new_hlc.slice(-12)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Causal HLC Operation Log */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">
                Causal Event Log ({telemetry.length})
              </span>
              <span className="truncate font-mono text-[10px] tabular-nums text-slate-400">
                HLC {currentHlc}
              </span>
            </div>

            <div className="max-h-36 space-y-1 overflow-y-auto pr-1 font-mono text-[11px]">
              {telemetry.length === 0 ? (
                <p className="py-5 text-center text-slate-400">Waiting for operations...</p>
              ) : (
                telemetry.map((ev) => {
                  const badgeColor =
                    ev.direction === 'CONFLICT'
                      ? 'bg-rose-100 text-rose-700'
                      : ev.direction === 'RBAC'
                        ? 'bg-amber-100 text-amber-800'
                        : ev.direction === 'REMOTE'
                          ? 'bg-sky-100 text-sky-700'
                          : ev.direction === 'LOCAL'
                            ? 'bg-indigo-100 text-indigo-700'
                            : 'bg-slate-200/70 text-slate-600';

                  return (
                    <div
                      key={ev.id}
                      className="flex items-center gap-2 rounded-md bg-white px-2 py-1 ring-1 ring-slate-200/60"
                    >
                      <span className="shrink-0 text-[10px] tabular-nums text-slate-400">
                        {ev.timestamp}
                      </span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${badgeColor}`}
                      >
                        {ev.direction}
                      </span>
                      <span className="shrink-0 text-slate-800">{ev.fieldPath}</span>
                      <span className="truncate text-slate-500">{ev.summary}</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Vercel-Style Floating Bottom Pill */}
      <div className="no-scrollbar pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto rounded-full border border-slate-200/90 bg-slate-900 px-2.5 py-1.5 text-white shadow-xl shadow-slate-900/20">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-slate-800 px-3 text-xs font-semibold text-slate-100 transition hover:bg-slate-700"
        >
          <Terminal className="h-3.5 w-3.5 text-indigo-400" />
          <span>Sync Lab</span>
          {outbox.length > 0 && (
            <span className="rounded-full bg-amber-400/20 px-1.5 py-0.2 font-mono text-[10px] text-amber-300 tabular-nums">
              {outbox.length}
            </span>
          )}
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          ) : (
            <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
          )}
        </button>

        <div className="mx-0.5 h-4 w-px shrink-0 bg-slate-700" />

        <button
          type="button"
          onClick={() => void toggleSimulatedOffline()}
          className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition ${
            isSimulatedOffline
              ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
              : 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/30'
          }`}
        >
          {isSimulatedOffline ? (
            <>
              <Wifi className="h-3.5 w-3.5" />
              <span>Go Online</span>
            </>
          ) : (
            <>
              <WifiOff className="h-3.5 w-3.5" />
              <span>Offline</span>
            </>
          )}
        </button>

        <button
          type="button"
          disabled={replayLoading}
          onClick={() => (isReplayMode ? handleExitReplay() : void enterReplayMode())}
          className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition ${
            isReplayMode
              ? 'bg-purple-500/30 text-purple-200'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
        >
          <History className="h-3.5 w-3.5 text-purple-400" />
          <span>Replay</span>
        </button>

        <button
          type="button"
          onClick={() => void simulateSevenDayReturn()}
          title="Clear local IndexedDB and restore from compacted server checkpoint"
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
        >
          <CalendarClock className="h-3.5 w-3.5 text-indigo-400" />
          <span className="hidden sm:inline">7-Day</span>
        </button>

        <button
          type="button"
          onClick={() => window.location.reload()}
          title="Hard reload tab to test IndexedDB cold boot"
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
        >
          <Zap className="h-3.5 w-3.5 text-amber-400" />
          <span className="hidden sm:inline">Crash</span>
        </button>

        <button
          type="button"
          onClick={() => void flushOutbox()}
          title="Force flush IndexedDB outbox"
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2 text-xs text-slate-300 transition hover:bg-slate-800 hover:text-white"
        >
          <RefreshCw className="h-3 w-3" />
          <span className="font-mono text-[11px] tabular-nums">{outbox.length}</span>
        </button>

        {metrics.lastDeltaBytes > 0 && (
          <span className="hidden rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-emerald-300 lg:inline">
            {metrics.lastDeltaBytes} B · {metrics.bandwidthSavedPct}% saved
          </span>
        )}
      </div>
    </div>
  );
}