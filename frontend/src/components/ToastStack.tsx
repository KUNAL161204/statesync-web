import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudDownload,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import type { TelemetryEvent } from '../types/state';

interface ToastItem {
  id: string;
  title: string;
  message: string;
  tone: 'indigo' | 'emerald' | 'rose' | 'amber' | 'sky';
}

function mapTelemetryToToast(ev: TelemetryEvent): ToastItem | null {
  if (ev.direction === 'CONFLICT') {
    return {
      id: ev.id,
      title: 'Split-Brain Conflict Detected',
      message: `${ev.fieldPath} — ${ev.summary}`,
      tone: 'rose',
    };
  }
  if (ev.direction === 'RBAC') {
    return {
      id: ev.id,
      title: 'RBAC Policy Updated',
      message: ev.summary,
      tone: 'amber',
    };
  }
  if (ev.direction === 'TAB_SYNC') {
    return {
      id: ev.id,
      title: 'Instant Tab Sync (0 Bytes)',
      message: `${ev.fieldPath} · BroadcastChannel (<1ms)`,
      tone: 'indigo',
    };
  }
  if (ev.direction === 'REMOTE') {
    return {
      id: ev.id,
      title: 'Synced from Remote Device',
      message: `${ev.fieldPath} · ${ev.summary}`,
      tone: 'sky',
    };
  }
  if (
    ev.fieldPath === 'network.chaos' ||
    ev.fieldPath === 'checkpoint.7d_return' ||
    ev.fieldPath === 'workspace' ||
    ev.fieldPath === 'replay.enter'
  ) {
    return {
      id: ev.id,
      title:
        ev.fieldPath === 'network.chaos'
          ? 'Connectivity Changed'
          : ev.fieldPath === 'checkpoint.7d_return'
            ? '7-Day Cold Return Complete'
            : ev.fieldPath === 'replay.enter'
              ? 'Time-Travel Loaded'
              : 'Workspace Reset',
      message: ev.summary,
      tone: ev.fieldPath === 'network.chaos' ? 'amber' : 'emerald',
    };
  }
  return null;
}

export function ToastStack() {
  const telemetry = useWorkspaceStore((s) => s.telemetry);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const hydratedRef = useRef(false);

  useEffect(() => {
    if (!hydratedRef.current) {
      telemetry.forEach((ev) => seenIdsRef.current.add(ev.id));
      hydratedRef.current = true;
      return;
    }

    const freshToasts: ToastItem[] = [];
    for (const ev of telemetry) {
      if (seenIdsRef.current.has(ev.id)) continue;
      seenIdsRef.current.add(ev.id);
      const mapped = mapTelemetryToToast(ev);
      if (mapped) freshToasts.push(mapped);
    }

    if (freshToasts.length === 0) return;

    setToasts((prev) => [...freshToasts, ...prev].slice(0, 3));

    freshToasts.forEach((item) => {
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
      }, 3400);
    });
  }, [telemetry]);

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed right-4 bottom-20 z-50 flex w-[calc(100vw-2rem)] max-w-xs flex-col gap-2 sm:bottom-20">
      {toasts.map((toast) => {
        const toneClasses =
          toast.tone === 'rose'
            ? 'border-rose-200 bg-white text-rose-900'
            : toast.tone === 'amber'
              ? 'border-amber-200 bg-white text-amber-950'
              : toast.tone === 'sky'
                ? 'border-sky-200 bg-white text-slate-900'
                : toast.tone === 'emerald'
                  ? 'border-emerald-200 bg-white text-slate-900'
                  : 'border-indigo-200 bg-white text-slate-900';

        const iconColor =
          toast.tone === 'rose'
            ? 'text-rose-600'
            : toast.tone === 'amber'
              ? 'text-amber-600'
              : toast.tone === 'sky'
                ? 'text-sky-600'
                : toast.tone === 'emerald'
                  ? 'text-emerald-600'
                  : 'text-indigo-600';

        return (
          <div
            key={toast.id}
            className={`animate-toast-in pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 shadow-lg shadow-slate-900/5 ${toneClasses}`}
          >
            <div className={`mt-0.5 shrink-0 ${iconColor}`}>
              {toast.tone === 'rose' ? (
                <AlertTriangle className="h-4 w-4" />
              ) : toast.tone === 'amber' ? (
                <ShieldAlert className="h-4 w-4" />
              ) : toast.tone === 'sky' ? (
                <CloudDownload className="h-4 w-4" />
              ) : toast.tone === 'emerald' ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold leading-tight">{toast.title}</p>
              <p className="mt-0.5 truncate text-[11px] text-slate-500">{toast.message}</p>
            </div>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}