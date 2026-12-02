import { Settings } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_EXPLAIN_LANGUAGE,
  EXPLAIN_QUICK_LANGUAGES,
  HINGLISH,
  LANGUAGES,
  explainLanguageLabel,
  isExplainLanguage,
  type ExplainLanguage,
  type ExplainResponse,
} from '@verba/shared';
import { connectionStatus, StatusDot } from '../components/ConnectionStatus';
import { localError } from '../components/errors';
import { openOptions } from '../components/navigation';
import { LogoMark } from '../components/Logo';
import { IconButton } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { CopyButton } from '../components/ui/CopyButton';
import { ErrorMessage } from '../components/ui/ErrorMessage';
import { fieldClass } from '../components/ui/fieldClass';
import { SegmentedControl, type SegmentOption } from '../components/ui/SegmentedControl';
import { Skeleton, Spinner } from '../components/ui/Spinner';
import { useExtensionState } from '../hooks/useExtensionState';
import { useStoredValue } from '../hooks/useStoredValue';
import { EXPLAIN_LANGUAGE_KEY, type PendingExplain } from '../shared/explain';
import type { ExtensionError } from '../shared/messages';
import { ExplanationText } from './ExplanationText';
import { explainOnce } from './explainOnce';
import { usePendingExplain } from './usePendingExplain';

const PREVIEW_CHARS = 300;
/** Wait before asking, so stepping through the language list does not spend a credit on every language passed. */
const LANGUAGE_SETTLE_MS = 400;

const QUICK_OPTIONS: readonly SegmentOption<ExplainLanguage>[] = EXPLAIN_QUICK_LANGUAGES.map(
  (value): SegmentOption<ExplainLanguage> => ({ value, label: explainLanguageLabel(value) }),
);

/** Hinglish first, then every supported language with its native name. */
const ALL_LANGUAGE_OPTIONS: readonly { code: ExplainLanguage; label: string }[] = [
  { code: HINGLISH, label: 'Hinglish' },
  ...LANGUAGES.filter((l) => l.code !== HINGLISH).map((l) => ({ code: l.code, label: `${l.nativeName} (${l.name})` })),
];

function loadingText(language: ExplainLanguage): string {
  return language === HINGLISH ? 'Samjha raha hoon…' : 'Explaining…';
}

type ExplainView =
  | { key: string; status: 'loading' }
  | { key: string; status: 'done'; data: ExplainResponse }
  | { key: string; status: 'error'; error: ExtensionError };

/** Identifies one explanation run; a change in any part means the card must reload. */
function requestKey(pending: PendingExplain, language: ExplainLanguage, nonce: number): string {
  return `${pending.requestedAt}|${language}|${nonce}`;
}

export function SidePanel() {
  const pending = usePendingExplain();
  const [language, setLanguage, languageLoaded] = useStoredValue(
    EXPLAIN_LANGUAGE_KEY,
    DEFAULT_EXPLAIN_LANGUAGE,
    isExplainLanguage,
  );
  const { state } = useExtensionState();
  const [view, setView] = useState<ExplainView>({ key: '', status: 'loading' });
  const [nonce, setNonce] = useState(0);
  const [notice, setNotice] = useState<ExtensionError | null>(null);
  const requestSeq = useRef(0);

  const status = connectionStatus(state);

  // Runs when the selection or the language changes, or on Retry after an error.
  // Responses from superseded requests are dropped via the sequence check and the cleanup.
  useEffect(() => {
    if (!languageLoaded || !pending) return;
    const id = ++requestSeq.current;
    const key = requestKey(pending, language, nonce);
    setView({ key, status: 'loading' });

    const timer = setTimeout(() => {
      explainOnce(pending, language)
        .then((res) => {
          if (id !== requestSeq.current) return;
          setView(res.ok ? { key, status: 'done', data: res.data } : { key, status: 'error', error: res.error });
        })
        .catch(() => {
          if (id !== requestSeq.current) return;
          setView({ key, status: 'error', error: localError('Verba did not respond. Try again.') });
        });
    }, LANGUAGE_SETTLE_MS);

    return () => {
      clearTimeout(timer);
      requestSeq.current += 1;
    };
  }, [pending, language, languageLoaded, nonce]);

  const rerun = () => setNonce((n) => n + 1);

  async function handleOpenSettings() {
    const ok = await openOptions();
    setNotice(ok ? null : localError('Could not open Verba settings.'));
  }

  const currentKey = pending && languageLoaded ? requestKey(pending, language, nonce) : null;
  const current = currentKey !== null && view.key === currentKey ? view : null;

  return (
    <div className="flex min-h-screen min-w-0 flex-col bg-bg text-fg">
      <header className="flex min-w-0 items-center gap-2 border-b border-border bg-surface px-4 py-3">
        <LogoMark size={22} />
        <span className="text-[14px] font-semibold tracking-tight">Verba</span>
        <span className="text-[13px] text-muted">Explain</span>
        <StatusDot tone={status.tone} label={status.label} className="ml-0.5" />
        <div className="ml-auto flex items-center gap-0.5">
          <IconButton icon={Settings} label="Settings" size="sm" onClick={() => void handleOpenSettings()} />
        </div>
      </header>

      <main className="min-w-0 flex-1 space-y-3 p-4">
        {notice && <ErrorMessage error={notice} compact />}

        <div className="space-y-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-wide text-subtle">Language</h2>
          <SegmentedControl
            label="Quick language"
            options={QUICK_OPTIONS}
            value={language}
            onChange={(value) => setLanguage(value)}
            size="sm"
            className="w-full"
          />
          <label className="block">
            <span className="sr-only">All languages</span>
            <select
              className={fieldClass}
              value={language}
              onChange={(e) => {
                if (isExplainLanguage(e.target.value)) setLanguage(e.target.value);
              }}
            >
              {ALL_LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {!pending && <EmptyState />}

        {pending && (
          <>
            <SelectedText key={pending.requestedAt} text={pending.text} site={pending.site} />

            <div aria-live="polite" className="min-w-0 space-y-3">
              {(!current || current.status === 'loading') && <LoadingCard language={language} />}

              {current?.status === 'error' && (
                <div className="space-y-2">
                  {/* Retrying cannot help once today's credits are gone. */}
                  <ErrorMessage
                    error={current.error}
                    onRetry={current.error.code === 'CREDIT_LIMIT_REACHED' ? undefined : rerun}
                  />
                  {current.error.code === 'CREDIT_LIMIT_REACHED' && state?.connected === false && (
                    <p className="text-[12px] leading-5 text-muted">
                      Click the Verba icon in the toolbar and choose Sign in. It is free.
                    </p>
                  )}
                </div>
              )}

              {current?.status === 'done' && (
                <ResultCard data={current.data} />
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function EmptyState() {
  return (
    <Card className="space-y-3 border-dashed text-center shadow-none">
      <p className="text-[13.5px] leading-6 text-fg">
        Select any text on a page, PDF or document, right-click and choose{' '}
        <strong className="font-semibold">Explain with Verba</strong>.
      </p>
      <p className="text-[12px] leading-5 text-subtle">
        Works on websites, social media, PDFs and files opened in Chrome.
      </p>
    </Card>
  );
}

function SelectedText({ text, site }: { text: string; site: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > PREVIEW_CHARS;
  const shown = long && !expanded ? `${text.slice(0, PREVIEW_CHARS).trimEnd()}…` : text;

  return (
    <Card role="region" aria-label="Selected text" tone="muted" className="space-y-2">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-wide text-subtle">You selected</h2>
        {site && (
          <span className="min-w-0 truncate text-[11px] text-subtle" title={site}>
            {site}
          </span>
        )}
      </div>
      <p className="whitespace-pre-wrap break-words text-[12.5px] leading-5 text-muted">{shown}</p>
      {long && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="text-[12px] font-medium text-brand hover:underline"
        >
          {expanded ? 'Show less' : 'Show more'}
        </button>
      )}
    </Card>
  );
}

function LoadingCard({ language }: { language: ExplainLanguage }) {
  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2 text-[13px] text-muted">
        <Spinner size={16} className="text-brand" />
        <span>{loadingText(language)}</span>
      </div>
      <div className="space-y-2" aria-hidden>
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-11/12" />
        <Skeleton className="h-3 w-4/6" />
      </div>
    </Card>
  );
}

function ResultCard({ data }: { data: ExplainResponse }) {
  const origin = [data.provider, data.model].filter(Boolean).join(' · ');
  return (
    <Card role="region" aria-label="Explanation" className="space-y-3">
      <h2 className="text-[11px] font-semibold uppercase tracking-wide text-subtle">Explanation</h2>
      <ExplanationText text={data.result} />
      <div className="flex flex-wrap items-center gap-2">
        <CopyButton text={data.result} label="Copy" />
      </div>
      {origin && <p className="text-[11px] text-subtle">Answered by {origin}</p>}
    </Card>
  );
}
