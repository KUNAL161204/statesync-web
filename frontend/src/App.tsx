import { useCallback, useEffect, useState } from 'react';
import { ChaosInspector } from './components/ChaosInspector';
import { CommandPalette } from './components/CommandPalette';
import { ConflictModal } from './components/ConflictModal';
import { DashboardCanvas } from './components/DashboardCanvas';
import { InspectorPanel } from './components/InspectorPanel';
import { PartialActionModal } from './components/PartialActionModal';
import { QrHandoffModal } from './components/QrHandoffModal';
import { QuickGuideModal } from './components/QuickGuideModal';
import { ResumeBanner } from './components/ResumeBanner';
import { ToastStack } from './components/ToastStack';
import { TopBar } from './components/TopBar';
import { WorkflowStepper } from './components/WorkflowStepper';
import { useWorkspaceStore } from './store/useWorkspaceStore';

export default function App() {
  const initialize = useWorkspaceStore((s) => s.initialize);
  const syncedTheme = useWorkspaceStore((s) => s.state.uiContext.theme);
  const mutateField = useWorkspaceStore((s) => s.mutateField);

  const [localFallbackTheme, setLocalFallbackTheme] = useState<'light' | 'dark'>(() => {
    return localStorage.getItem('statesync_theme') === 'dark' ? 'dark' : 'light';
  });
  const [commandOpen, setCommandOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const activeTheme = syncedTheme ?? localFallbackTheme;
  const isDark = activeTheme === 'dark';

  useEffect(() => {
    void initialize();
  }, [initialize]);

  // Apply .dark class to <html> whenever local or remote theme updates
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem('statesync_theme', activeTheme);
  }, [activeTheme, isDark]);

  // Global Ctrl+K / Cmd+K shortcut for Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleTheme = useCallback(() => {
    const nextTheme: 'light' | 'dark' = isDark ? 'light' : 'dark';
    setLocalFallbackTheme(nextTheme);
    mutateField('uiContext.theme', nextTheme, 'ui_context', { debounceMs: 0 });
  }, [isDark, mutateField]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 lg:h-screen lg:overflow-hidden">
      <TopBar
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onOpenCommandPalette={() => setCommandOpen(true)}
        onOpenGuide={() => setGuideOpen(true)}
      />
      <WorkflowStepper />
      <ResumeBanner />

      <div className="relative flex flex-1 flex-col lg:min-h-0 lg:flex-row">
        <DashboardCanvas />
        <InspectorPanel />
      </div>

      <ChaosInspector />
      <ToastStack />
      <PartialActionModal />
      <ConflictModal />
      <QrHandoffModal />
      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onOpenGuide={() => setGuideOpen(true)}
        onToggleTheme={toggleTheme}
        isDark={isDark}
      />
      <QuickGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        onToggleTheme={toggleTheme}
      />
    </div>
  );
}