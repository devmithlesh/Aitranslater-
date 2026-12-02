import { GUIDE_PATH } from '@verba/shared';
import { ArrowLeft, BookOpen, Clock, ExternalLink, Languages, LogIn, LogOut, MessageSquarePlus, Settings, Sparkles, Star } from 'lucide-react';
import { useState } from 'react';
import { connectionStatus } from '../components/ConnectionStatus';
import { localError } from '../components/errors';
import { openDashboard, openOptions } from '../components/navigation';
import { LogoMark } from '../components/Logo';
import { IconButton } from '../components/ui/Button';
import { ErrorMessage } from '../components/ui/ErrorMessage';
import { Skeleton } from '../components/ui/Spinner';
import { useExtensionState } from '../hooks/useExtensionState';
import { sendToBackground, type ExtensionError } from '../shared/messages';
import { AuthPanel, type AuthMode } from './AuthPanel';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { ExplainSelectionCard } from './ExplainSelectionCard';
import { GuestProvider } from './shared/guest';
import { openShortcutSettings, useShortcuts } from './shared/useShortcuts';
import { FeedbackPanel } from './feedback/FeedbackPanel';
import { HistoryPanel } from './history/HistoryPanel';
import type { HistoryEntry, RestoreRequest } from './history/historyStore';
import { TranslatorView } from './translator/TranslatorView';
import { WriteView } from './writer/WriteView';

type Tab = 'translate' | 'write';
/** Which side panel is open in place of the tools. */
type Panel = 'none' | 'history' | 'saved';

export function Popup() {
  const { state, loading, error, refresh } = useExtensionState();
  const [notice, setNotice] = useState<ExtensionError | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode>('signin');
  const [signingOut, setSigningOut] = useState(false);
  const [tab, setTab] = useState<Tab>('translate');
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  /** Signed-out visitors use the tools first; this swaps them for the sign-in form. */
  const [authOpen, setAuthOpen] = useState(false);
  const [panel, setPanel] = useState<Panel>('none');
  /** Requests that load a History or Saved entry back into the Translate or Ask AI box. */
  const [restore, setRestore] = useState<{ translate?: RestoreRequest; write?: RestoreRequest }>({});
  const status = connectionStatus(state);
  const shortcuts = useShortcuts();

  async function handleOpenDashboard() {
    const res = await openDashboard();
    setNotice(res.ok ? null : res.error);
  }

  /** The how-to page (with the video) on the website. */
  async function handleOpenGuide() {
    const res = await openDashboard(GUIDE_PATH);
    setNotice(res.ok ? null : res.error);
  }

  async function handleOpenSettings() {
    const ok = await openOptions();
    setNotice(ok ? null : localError('Could not open Verba settings.'));
  }

  async function handleSignOut() {
    setSigningOut(true);
    const res = await sendToBackground({ type: 'verba:disconnect' });
    setSigningOut(false);
    setNotice(res.ok ? null : res.error);
    refresh();
  }

  /** Opens History or Saved; opening the one already open closes it. Only one side panel is open at a time. */
  function togglePanel(next: Exclude<Panel, 'none'>) {
    setFeedbackOpen(false);
    setAuthOpen(false);
    setPanel((current) => (current === next ? 'none' : next));
  }

  /** Loads an entry into its tab. Replies have no box to load into: they are copied (resolves true if that worked). */
  async function openEntry(entry: HistoryEntry): Promise<boolean> {
    if (entry.kind === 'reply') {
      try {
        await navigator.clipboard.writeText(entry.output);
        return true;
      } catch {
        return false;
      }
    }
    if (entry.kind === 'translate') {
      setTab('translate');
      setRestore((r) => ({
        ...r,
        translate: { input: entry.input, from: entry.from, to: entry.to, nonce: Date.now() },
      }));
    } else {
      setTab('write');
      setRestore((r) => ({ ...r, write: { input: entry.input, nonce: Date.now() } }));
    }
    setPanel('none');
    return true;
  }

  const connected = state?.connected === true;
  const signedOutReady = state !== null && !connected;
  const guestValue = {
    isGuest: signedOutReady,
    openAuth: (mode: AuthMode) => {
      setPanel('none');
      setAuthMode(mode);
      setAuthOpen(true);
    },
  };

  const pill = signedOutReady
    ? { label: 'Free', className: 'bg-brand-soft text-brand' }
    : status.tone === 'success'
      ? { label: 'Ready', className: 'bg-success-soft text-success' }
      : status.tone === 'warning'
        ? { label: status.label, className: 'bg-warning-soft text-warning' }
        : { label: status.label, className: 'bg-surface-2 text-muted' };

  const navItem =
    'inline-flex h-10 flex-1 flex-col items-center justify-center gap-0.5 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/40';

  return (
    <div className="flex max-h-[580px] min-h-[240px] min-w-0 flex-col overflow-x-hidden bg-bg text-fg">
      <header className="flex min-w-0 items-center gap-2 border-b border-border bg-surface px-3 py-2.5">
        <LogoMark size={24} />
        <span className="text-[15px] font-semibold tracking-tight">Verba</span>
        <span
          title={status.label}
          className={`ml-1 inline-flex h-5 min-w-0 max-w-[150px] items-center gap-1.5 rounded-full px-2 text-[11px] font-medium ${pill.className}`}
        >
          <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
          <span className="truncate">{pill.label}</span>
        </span>
        <div className="ml-auto flex items-center gap-0.5">
          {signedOutReady && (
            // Free use comes first: this opens the form, and the same spot takes the visitor back.
            <button
              type="button"
              onClick={() => {
                setPanel('none');
                setAuthMode('signin');
                setAuthOpen((open) => !open);
              }}
              className="mr-1 inline-flex h-6 items-center gap-1 rounded-md bg-brand-gradient px-2.5 text-[11.5px] font-semibold text-brand-fg transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
            >
              {authOpen ? <ArrowLeft size={12} aria-hidden /> : <LogIn size={12} aria-hidden />}
              {authOpen ? 'Back' : 'Sign in'}
            </button>
          )}
          {connected && (
            <>
              <IconButton
                icon={MessageSquarePlus}
                label="Send feedback"
                size="sm"
                active={feedbackOpen}
                onClick={() => {
                  setPanel('none');
                  setFeedbackOpen((open) => !open);
                }}
              />
              <IconButton icon={ExternalLink} label="Open dashboard" size="sm" onClick={() => void handleOpenDashboard()} />
              <IconButton
                icon={LogOut}
                label="Sign out"
                size="sm"
                disabled={signingOut}
                aria-busy={signingOut || undefined}
                onClick={() => void handleSignOut()}
              />
            </>
          )}
          <IconButton icon={BookOpen} label="How to use Verba" size="sm" onClick={() => void handleOpenGuide()} />
        </div>
      </header>

      {/* overflow-x-hidden: a panel sliding in from the side must never show a sideways scrollbar. */}
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        {notice && (
          <div className="px-3 pt-3">
            <ErrorMessage error={notice} compact />
          </div>
        )}

        {loading && !state && <PopupSkeleton />}

        {!loading && !state && (
          <div className="p-3">
            <ErrorMessage
              error={error ?? localError('Verba did not respond. Try again.')}
              onRetry={refresh}
            />
          </div>
        )}

        {state && !connected && authOpen && (
          <AuthPanel
            mode={authMode}
            onModeChange={setAuthMode}
            onSignedIn={() => {
              setAuthOpen(false);
              refresh();
            }}
          />
        )}

        {state && connected && feedbackOpen && (
          <div className="animate-push-in">
            <FeedbackPanel onBack={() => setFeedbackOpen(false)} />
          </div>
        )}

        {panel !== 'none' && (
          <div key={panel} className="animate-push-in">
            <HistoryPanel mode={panel} onClose={() => setPanel('none')} onOpen={openEntry} />
          </div>
        )}

        {state && (
          <GuestProvider value={guestValue}>
          {/* Hidden, not unmounted, while a visitor signs in or a side panel is open: what they typed and the result stay for when they come back. */}
          <div
            hidden={feedbackOpen || panel !== 'none' || (!connected && authOpen)}
            className="min-w-0 space-y-4 p-4"
          >
            <SegmentedControl
              label="Verba mode"
              size="md"
              className="w-full"
              value={tab}
              onChange={setTab}
              options={[
                { value: 'translate', label: 'Translate', icon: Languages },
                { value: 'write', label: 'Ask AI', icon: Sparkles },
              ]}
            />
            {/* Hidden, not unmounted: remounting would re-run the translator's auto-translate and spend a credit. */}
            <div hidden={tab !== 'translate'} className="space-y-3 animate-page-in">
              <ExplainSelectionCard settings={state.settings} />
              <TranslatorView
                settings={state.settings}
                active={tab === 'translate' && !feedbackOpen && panel === 'none'}
                restore={restore.translate}
              />
            </div>
            <div hidden={tab !== 'write'} className="animate-page-in">
              <WriteView
                settings={state.settings}
                active={tab === 'write' && !feedbackOpen && panel === 'none'}
                restore={restore.write}
              />
            </div>
          </div>
          </GuestProvider>
        )}
      </div>

      <footer className="min-w-0 border-t border-border bg-surface">
        {/* One line, cut off with … if the window is narrow. */}
        <p className="truncate px-3 pt-2 text-[11px] leading-4 text-subtle">
          {shortcuts.translateInPlace ? (
            <>
              <span className="font-medium text-muted">{shortcuts.translateInPlace}</span> translates what you typed
            </>
          ) : (
            <>
              Translate without opening Verba:{' '}
              <button
                type="button"
                onClick={openShortcutSettings}
                className="font-medium text-brand underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
              >
                set a shortcut
              </button>
            </>
          )}
        </p>
        <nav aria-label="Verba sections" className="mt-1 grid grid-cols-3 border-t border-border">
          <button
            type="button"
            onClick={() => togglePanel('history')}
            aria-pressed={panel === 'history'}
            className={`${navItem} ${panel === 'history' ? 'text-brand' : 'text-muted hover:text-fg'}`}
          >
            <Clock size={15} strokeWidth={2} aria-hidden />
            History
          </button>
          <button
            type="button"
            onClick={() => togglePanel('saved')}
            aria-pressed={panel === 'saved'}
            className={`${navItem} ${panel === 'saved' ? 'text-brand' : 'text-muted hover:text-fg'}`}
          >
            <Star size={15} strokeWidth={2} aria-hidden fill={panel === 'saved' ? 'currentColor' : 'none'} />
            Saved
          </button>
          <button
            type="button"
            onClick={() => void handleOpenSettings()}
            className={`${navItem} text-muted hover:text-fg`}
          >
            <Settings size={15} strokeWidth={2} aria-hidden />
            Settings
          </button>
        </nav>
      </footer>
    </div>
  );
}

function PopupSkeleton() {
  return (
    <div className="space-y-3 p-3" aria-label="Loading Verba">
      <Skeleton className="h-8 w-full" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-8 w-2/3" />
    </div>
  );
}
