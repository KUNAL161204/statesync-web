import { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  ExternalLink,
  FileSpreadsheet,
  HelpCircle,
  History,
  Moon,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  Shield,
  Sun,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onOpenGuide: () => void;
  onToggleTheme: () => void;
  isDark: boolean;
}

interface CommandAction {
  id: string;
  label: string;
  description: string;
  group: 'Workspace' | 'Sync & Demo' | 'Appearance & RBAC';
  icon: typeof Search;
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  onOpenGuide,
  onToggleTheme,
  isDark,
}: CommandPaletteProps) {
  const {
    identity,
    isSimulatedOffline,
    isReplayMode,
    mutateField,
    setQrModalOpen,
    toggleSimulatedOffline,
    enterReplayMode,
    exitReplayMode,
    simulateSevenDayReturn,
    setDemoRole,
    resetDemoWorkspace,
  } = useWorkspaceStore();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const actions = useMemo<CommandAction[]>(
    () => [
      {
        id: 'theme',
        label: isDark ? 'Switch to Light Mode (Synced)' : 'Switch to Dark Mode (Synced)',
        description: 'Syncs theme preference across all connected devices via UI micro-state',
        group: 'Appearance & RBAC',
        icon: isDark ? Sun : Moon,
        run: onToggleTheme,
      },
      {
        id: 'add-widget',
        label: 'Add Dashboard Widget',
        description: 'Create a new synced KPI, chart, or table card on the canvas',
        group: 'Workspace',
        icon: Plus,
        run: () => {
          mutateField('pendingActions.activeModal', 'ADD_WIDGET', 'pending_action');
          mutateField('pendingActions.modalStep', 1, 'pending_action');
        },
      },
      {
        id: 'export-wizard',
        label: 'Open Resumable Export Wizard',
        description: 'Multi-step form that survives tab crashes and device hand-offs',
        group: 'Workspace',
        icon: FileSpreadsheet,
        run: () => {
          mutateField('pendingActions.activeModal', 'EXPORT_REPORT', 'pending_action');
          mutateField('pendingActions.modalStep', 1, 'pending_action');
        },
      },
      {
        id: 'qr-handoff',
        label: 'Hand Off Session via QR Code',
        description: 'Scan on a phone to resume your exact workflow stage and unsaved draft',
        group: 'Sync & Demo',
        icon: QrCode,
        run: () => setQrModalOpen(true),
      },
      {
        id: 'second-device',
        label: 'Open 2nd Isolated Device Tab',
        description: 'Launches Tablet B / Laptop A side-by-side for live conflict demos',
        group: 'Sync & Demo',
        icon: ExternalLink,
        run: () => {
          const url = new URL(window.location.href);
          const nextDev = identity.deviceId === 'tablet-b' ? 'laptop-a' : 'tablet-b';
          const nextLabel = nextDev === 'tablet-b' ? 'Tablet B (Simulated)' : 'Laptop A (Simulated)';
          url.searchParams.set('device', nextDev);
          url.searchParams.set('label', nextLabel);
          window.open(url.toString(), '_blank', 'noopener,noreferrer');
        },
      },
      {
        id: 'toggle-offline',
        label: isSimulatedOffline ? 'Go Back Online & Flush Outbox' : 'Simulate Offline Outage',
        description: isSimulatedOffline
          ? 'Reconnect WebSocket and push queued IndexedDB deltas'
          : 'Disconnect network and buffer edits locally in IndexedDB',
        group: 'Sync & Demo',
        icon: isSimulatedOffline ? Wifi : WifiOff,
        run: () => void toggleSimulatedOffline(),
      },
      {
        id: 'replay',
        label: isReplayMode ? 'Exit Time-Travel Replay' : 'Start Time-Travel State Replay',
        description: 'Scrub chronologically through the event-sourced operation log',
        group: 'Sync & Demo',
        icon: History,
        run: () => (isReplayMode ? exitReplayMode() : void enterReplayMode()),
      },
      {
        id: 'seven-day',
        label: 'Simulate 7-Day Cold Return',
        description: 'Wipes local IndexedDB cache and restores from compacted server checkpoint',
        group: 'Sync & Demo',
        icon: CalendarClock,
        run: () => void simulateSevenDayReturn(),
      },
      {
        id: 'crash',
        label: 'Simulate Browser Crash (Hard Reload)',
        description: 'Reloads tab immediately to prove <20ms IndexedDB cold-boot recovery',
        group: 'Sync & Demo',
        icon: Zap,
        run: () => window.location.reload(),
      },
      {
        id: 'role-viewer',
        label: 'Set Live RBAC Role → Viewer',
        description: 'Triggers Permission Drift Sandbox on offline editors',
        group: 'Appearance & RBAC',
        icon: Shield,
        run: () => void setDemoRole('viewer'),
      },
      {
        id: 'role-admin',
        label: 'Set Live RBAC Role → Admin',
        description: 'Unlocks Stage 4 Dashboard Publishing',
        group: 'Appearance & RBAC',
        icon: Shield,
        run: () => void setDemoRole('admin'),
      },
      {
        id: 'guide',
        label: 'Open Interactive Guide & Walkthrough',
        description: 'Plain-English overview and 1-click demo scenarios',
        group: 'Workspace',
        icon: HelpCircle,
        run: onOpenGuide,
      },
      {
        id: 'reset',
        label: 'Reset Workspace to Clean Seed',
        description: 'Clears operation log and resets all connected devices',
        group: 'Sync & Demo',
        icon: RotateCcw,
        run: () => void resetDemoWorkspace(),
      },
    ],
    [
      isDark,
      isSimulatedOffline,
      isReplayMode,
      identity.deviceId,
      mutateField,
      onToggleTheme,
      onOpenGuide,
      setQrModalOpen,
      toggleSimulatedOffline,
      enterReplayMode,
      exitReplayMode,
      simulateSevenDayReturn,
      setDemoRole,
      resetDemoWorkspace,
    ]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q)
    );
  }, [actions, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) =>
          filtered.length ? (i - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter' && filtered[selectedIndex]) {
        e.preventDefault();
        filtered[selectedIndex].run();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, filtered, selectedIndex, onClose]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 p-4 pt-[12vh] backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-toast-in w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-200 px-4 py-3">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command or search actions..."
            className="w-full border-0! bg-transparent! text-sm text-slate-900 focus:outline-none"
          />
          <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              No matching actions for &ldquo;{query}&rdquo;
            </p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                    active ? 'bg-indigo-50 text-indigo-700' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      active ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-slate-900">
                        {item.label}
                      </span>
                      <span className="shrink-0 text-[10px] text-slate-400">{item.group}</span>
                    </div>
                    <p className="truncate text-[11px] text-slate-500">{item.description}</p>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 py-2 text-[11px] text-slate-500">
          <span>Use ↑↓ arrows and Enter to run</span>
          <span className="font-mono">Ctrl + K</span>
        </div>
      </div>
    </div>
  );
}