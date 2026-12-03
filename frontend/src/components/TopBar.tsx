import {
  Cloud,
  CloudOff,
  Command,
  ExternalLink,
  FileSpreadsheet,
  HelpCircle,
  History,
  Layers,
  Monitor,
  Moon,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Shield,
  Smartphone,
  Sun,
} from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';

interface TopBarProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenCommandPalette: () => void;
  onOpenGuide: () => void;
}

const AVATAR_PALETTE = [
  'bg-indigo-600 text-white',
  'bg-emerald-600 text-white',
  'bg-violet-600 text-white',
  'bg-sky-600 text-white',
  'bg-amber-600 text-white',
];

function getInitials(label: string): string {
  const words = label
    .replace(/[()]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'DV';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function avatarColorFor(id: string): string {
  let sum = 0;
  for (let i = 0; i < id.length; i += 1) {
    sum += id.charCodeAt(i);
  }
  return AVATAR_PALETTE[sum % AVATAR_PALETTE.length];
}

export function TopBar({
  isDark,
  onToggleTheme,
  onOpenCommandPalette,
  onOpenGuide,
}: TopBarProps) {
  const {
    identity,
    state,
    liveRole,
    isBooting,
    browserOnline,
    isSimulatedOffline,
    wsConnected,
    isSyncing,
    outbox,
    conflicts,
    activeDevices,
    currentSeq,
    stateHash,
    hashConvergedPulse,
    isReplayMode,
    mutateField,
    resetDemoWorkspace,
    setQrModalOpen,
  } = useWorkspaceStore();

  const effectivelyOnline = browserOnline && !isSimulatedOffline;

  const isMobileIdentity =
    identity.deviceLabel.toLowerCase().includes('tablet') ||
    identity.deviceLabel.toLowerCase().includes('phone') ||
    identity.deviceLabel.toLowerCase().includes('mobile') ||
    identity.deviceLabel.toLowerCase().includes('android') ||
    identity.deviceLabel.toLowerCase().includes('ios');

  const visibleDevices =
    activeDevices.length > 0
      ? activeDevices
      : [
          {
            device_id: identity.deviceId,
            device_label: identity.deviceLabel,
            user_id: identity.userId,
            connected_at: '',
          },
        ];

  const openSecondDevice = () => {
    const url = new URL(window.location.href);
    const nextDev = identity.deviceId === 'tablet-b' ? 'laptop-a' : 'tablet-b';
    const nextLabel = nextDev === 'tablet-b' ? 'Tablet B (Simulated)' : 'Laptop A (Simulated)';
    url.searchParams.set('device', nextDev);
    url.searchParams.set('label', nextLabel);
    window.open(url.toString(), '_blank', 'noopener,noreferrer');
  };

  const openExportModal = () => {
    mutateField('pendingActions.activeModal', 'EXPORT_REPORT', 'pending_action');
    if (!state.pendingActions.modalStep || state.pendingActions.modalStep < 1) {
      mutateField('pendingActions.modalStep', 1, 'pending_action');
    }
  };

  const openAddWidgetModal = () => {
    mutateField('pendingActions.activeModal', 'ADD_WIDGET', 'pending_action');
    mutateField('pendingActions.modalStep', 1, 'pending_action');
  };

  const roleBadgeClass =
    liveRole === 'admin'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : liveRole === 'editor'
        ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
        : 'bg-amber-50 text-amber-700 border-amber-200';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur">
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 sm:px-5">
        {/* Left: Brand & Device Context */}
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-xs">
            <Layers className="h-4 w-4" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-semibold tracking-tight text-slate-900">
                StateSync Studio
              </h1>
              {isReplayMode && (
                <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-semibold text-purple-700">
                  <History className="h-3 w-3" />
                  Replay
                </span>
              )}
              <span
                title="Deterministic FNV-1a State Convergence Hash"
                className={`hidden rounded-md border px-1.5 py-0.5 font-mono text-[11px] tabular-nums transition-all sm:inline-block ${
                  hashConvergedPulse
                    ? 'border-emerald-400 bg-emerald-50 text-emerald-700 ring-2 ring-emerald-200'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                #{currentSeq} · {stateHash}
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
              {isMobileIdentity ? (
                <Smartphone className="h-3 w-3 shrink-0 text-indigo-500" />
              ) : (
                <Monitor className="h-3 w-3 shrink-0 text-indigo-500" />
              )}
              <span className="truncate">{identity.deviceLabel}</span>
            </div>
          </div>
        </div>

        {/* Center: Live Sync Status + Role + Presence Avatars */}
        <div className="hidden items-center gap-2.5 lg:flex">
          <div
            className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium tabular-nums ${
              !effectivelyOnline
                ? 'border-rose-200 bg-rose-50 text-rose-700'
                : wsConnected
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-700'
            }`}
          >
            {!effectivelyOnline ? (
              <>
                <CloudOff className="h-3.5 w-3.5" />
                <span>Offline ({outbox.length} queued)</span>
              </>
            ) : isSyncing ? (
              <>
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                <span>Syncing</span>
              </>
            ) : wsConnected ? (
              <>
                <Cloud className="h-3.5 w-3.5" />
                <span>Synced</span>
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Reconnecting</span>
              </>
            )}
          </div>

          <div
            className={`inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-medium capitalize ${roleBadgeClass}`}
          >
            <Shield className="h-3 w-3" />
            <span>{liveRole}</span>
          </div>

          {conflicts.length > 0 && (
            <span className="inline-flex h-7 animate-pulse items-center rounded-full border border-rose-300 bg-rose-100 px-2.5 text-xs font-semibold tabular-nums text-rose-700">
              {conflicts.length} Conflict{conflicts.length > 1 ? 's' : ''}
            </span>
          )}

          {/* Overlapping Device Presence Avatar Stack */}
          <div
            className="flex items-center pl-1"
            title={`Connected devices: ${visibleDevices.map((d) => d.device_label).join(', ')}`}
          >
            <div className="flex -space-x-2">
              {visibleDevices.slice(0, 4).map((dev) => {
                const isSelf = dev.device_id === identity.deviceId;
                return (
                  <div
                    key={dev.device_id}
                    title={`${dev.device_label}${isSelf ? ' (This Device)' : ''}`}
                    className={`relative flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-semibold ring-2 ring-white ${avatarColorFor(
                      dev.device_id
                    )}`}
                  >
                    {getInitials(dev.device_label)}
                    <span className="absolute right-0 bottom-0 h-2 w-2 rounded-full bg-emerald-400 ring-1 ring-white" />
                  </div>
                );
              })}
              {visibleDevices.length > 4 && (
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-700 ring-2 ring-white">
                  +{visibleDevices.length - 4}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Standardized h-8 Action Buttons + Theme + Guide + Cmd+K */}
        <div className="flex shrink-0 items-center gap-1.5">
          <span
            title={!effectivelyOnline ? 'Offline' : wsConnected ? 'Live Synced' : 'Reconnecting'}
            className={`mr-0.5 h-2.5 w-2.5 rounded-full lg:hidden ${
              !effectivelyOnline
                ? 'bg-rose-500'
                : wsConnected
                  ? 'bg-emerald-500'
                  : 'bg-amber-400'
            }`}
          />

          <button
            type="button"
            onClick={onOpenCommandPalette}
            title="Quick Actions (Ctrl + K)"
            className="hidden h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-500 transition hover:border-indigo-300 hover:text-slate-900 md:inline-flex"
          >
            <Command className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Actions</span>
            <kbd className="rounded bg-white px-1 py-0.2 font-mono text-[10px] text-slate-500 ring-1 ring-slate-200">
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            disabled={isReplayMode}
            onClick={openAddWidgetModal}
            title="Add KPI Widget"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5 text-indigo-600" />
            <span className="hidden sm:inline">Widget</span>
          </button>

          <button
            type="button"
            disabled={isReplayMode}
            onClick={openExportModal}
            title="Open Resumable Export Wizard"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-500 disabled:opacity-40 sm:px-3"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export</span>
          </button>

          <button
            type="button"
            onClick={() => setQrModalOpen(true)}
            title="Hand off this exact session to a phone via QR code"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 shadow-xs transition hover:border-indigo-300 hover:text-indigo-700 sm:px-2.5"
          >
            <QrCode className="h-3.5 w-3.5 text-indigo-600" />
            <span className="hidden lg:inline">QR</span>
          </button>

          <button
            type="button"
            onClick={openSecondDevice}
            title="Open a 2nd isolated device session in a new tab"
            className="hidden h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 sm:inline-flex"
          >
            <ExternalLink className="h-3.5 w-3.5 text-slate-500" />
            <span className="hidden xl:inline">2nd Device</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title={isDark ? 'Switch to Light Mode (synced)' : 'Switch to Dark Mode (synced)'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-xs transition hover:border-indigo-300 hover:text-indigo-600"
          >
            {isDark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={onOpenGuide}
            title="Interactive Quick Guide & Demo Walkthrough"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-xs transition hover:border-indigo-300 hover:text-indigo-600"
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void resetDemoWorkspace()}
            title="Reset workspace to clean initial seed"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 shadow-xs transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Razor-Thin 2px Top Sync Progress Bar */}
      <div className="relative h-0.5 w-full overflow-hidden bg-transparent">
        {(isSyncing || isBooting) && (
          <div className="animate-sync-bar absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-indigo-600 to-transparent" />
        )}
      </div>
    </header>
  );
}