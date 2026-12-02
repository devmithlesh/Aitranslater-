import { AUTO_LANGUAGE, languageName, MAX_INPUT_CHARS, type RewriteStyle } from '@verba/shared';
import { ArrowLeftRight, Eraser, History, Languages, Square, Trash2, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Button,
  Card,
  CardHeader,
  CopyButton,
  EmptyState,
  ErrorState,
  IconButton,
  LanguageSelect,
  PageHeader,
  PrivacyNotice,
  Switch,
} from '@/components/ui';
import { CreditsBadge } from '@/features/credits/CreditsBadge';
import { LimitReachedCard } from '@/features/credits/LimitReachedCard';
import {
  addWebHistory,
  clearWebHistory,
  removeWebHistory,
  setWebHistoryEnabled,
  useWebHistory,
  type WebHistoryEntry,
} from '@/features/history/deviceHistory';
import { useSpeak } from '@/features/history/useSpeak';
import { canSubmit } from '@/features/tools/text';
import { isNotConfiguredError, NotConfiguredCard } from '@/features/variants/NotConfiguredCard';
import { ResultsSkeleton } from '@/features/variants/ResultsSkeleton';
import { activeVariantOf, VariantResults } from '@/features/variants/VariantResults';
import { useMeQuery, useTranslateVariantsMutation, api, type AppError } from '@/store/api';
import { useAppDispatch } from '@/store';
import { cn } from '@/utils/cn';
import { formatNumber } from '@/utils/format';

const CREDIT_LIMIT_CODE = 'CREDIT_LIMIT_REACHED';
const HISTORY_SHOWN = 8;

const relativeFormat = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/** "5 minutes ago", "yesterday"; "just now" under a minute. */
function timeAgo(at: number, now: number): string {
  const seconds = Math.round((at - now) / 1000);
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return relativeFormat.format(Math.round(seconds / size), unit);
  }
  return 'just now';
}

export default function VariantTranslatorPage() {
  const [text, setText] = useState('');
  const [sourceLang, setSourceLang] = useState<string>(AUTO_LANGUAGE);
  const [targetLang, setTargetLang] = useState('en');
  const [selectedStyle, setSelectedStyle] = useState<RewriteStyle | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const [translateVariants, { data, error, isLoading, originalArgs, reset }] = useTranslateVariantsMutation();
  const me = useMeQuery();
  const canRun = canSubmit(text) && !isLoading;
  const limitReached = (error as AppError | undefined)?.code === CREDIT_LIMIT_CODE;
  const over = text.length > MAX_INPUT_CHARS;

  // A failed run does not invalidate the cached credits, so re-read them once when the limit is hit.
  const dispatch = useAppDispatch();
  useEffect(() => {
    if (limitReached) dispatch(api.util.invalidateTags(['Me']));
  }, [limitReached, dispatch]);

  // Save each successful translation to this browser's history (no-op when history is off).
  useEffect(() => {
    const first = data?.variants[0];
    if (!data || !originalArgs || !first) return;
    addWebHistory({ input: originalArgs.text, output: first.text, from: originalArgs.sourceLang, to: originalArgs.targetLang });
  }, [data, originalArgs]);

  // The language the result was requested in, so the header matches the text on screen.
  const resultLang = originalArgs?.targetLang ?? targetLang;
  const active = data ? activeVariantOf(data, selectedStyle) : undefined;
  const shownText = active?.text ?? '';
  const { supported: speechSupported, speaking, toggle: toggleSpeech, stop: stopSpeech } = useSpeak();
  // Stop reading when the shown text changes.
  useEffect(() => stopSpeech(), [shownText, stopSpeech]);

  const detected = data?.detectedSourceLang ?? null;
  const swapDisabled = sourceLang === AUTO_LANGUAGE && !detected;

  const run = () => {
    if (canRun) void translateVariants({ text, sourceLang, targetLang });
  };

  const swap = () => {
    if (swapDisabled) return;
    const newTarget = sourceLang === AUTO_LANGUAGE ? detected : sourceLang;
    if (!newTarget) return;
    setSourceLang(targetLang);
    setTargetLang(newTarget);
  };

  const clearAll = () => {
    setText('');
    reset();
    inputRef.current?.focus();
  };

  // Loads a history row back into the editor. It does not translate, and the old result is dropped.
  const loadEntry = (entry: WebHistoryEntry) => {
    setText(entry.input);
    setSourceLang(entry.from);
    setTargetLang(entry.to);
    reset();
    inputRef.current?.focus();
  };

  let output: ReactNode;
  if (isLoading) {
    output = <ResultsSkeleton />;
  } else if (limitReached) {
    output = <LimitReachedCard resetsAt={me.data?.credits.resetsAt} />;
  } else if (error) {
    output = isNotConfiguredError(error) ? <NotConfiguredCard /> : <ErrorState error={error} onRetry={run} />;
  } else if (data) {
    output = <VariantResults result={data} targetLang={resultLang} selected={selectedStyle} onSelect={setSelectedStyle} />;
  } else {
    output = <EmptyState icon={Languages} title="Your translation appears here" description='Try: "hi tum kese ho"' />;
  }

  return (
    <div>
      <PageHeader
        title="Translator"
        description="Type in any language — get clear English in every tone."
        icon={<Languages size={20} strokeWidth={2} />}
        actions={<CreditsBadge />}
      />

      {/* Stacked on mobile so the dropdowns never run past the screen edge. */}
      <div className="mb-5 flex flex-col gap-2 rounded-2xl border border-border bg-surface p-2 shadow-card sm:flex-row sm:items-center">
        <LanguageSelect
          label="Source language"
          value={sourceLang}
          onChange={setSourceLang}
          allowAuto
          detected={detected}
          className="min-w-0 flex-1"
        />
        <IconButton
          icon={ArrowLeftRight}
          label="Swap languages"
          disabled={swapDisabled}
          onClick={swap}
          className="mx-auto rotate-90 sm:mx-0 sm:rotate-0"
        />
        <LanguageSelect label="Target language" value={targetLang} onChange={setTargetLang} className="min-w-0 flex-1" />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="flex min-w-0 flex-col overflow-hidden focus-within:border-brand/50 focus-within:ring-4 focus-within:ring-brand/10">
          <textarea
            ref={inputRef}
            aria-label="Text to translate"
            aria-keyshortcuts="Control+Enter Meta+Enter"
            dir="auto"
            spellCheck
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                run();
              }
            }}
            placeholder="Type or paste text in any language…"
            className="min-h-56 w-full flex-1 resize-none bg-transparent px-5 py-4 text-[15px] leading-7 text-fg placeholder:text-subtle focus:outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
          />
          <div className="flex flex-wrap items-center gap-2 border-t border-border px-3 py-2.5">
            <IconButton icon={Eraser} label="Clear text and result" disabled={!text && !data && !error} onClick={clearAll} />
            <span className={cn('text-[12px] tabular-nums', over ? 'font-medium text-danger' : 'text-subtle')}>
              {formatNumber(text.length)} / {formatNumber(MAX_INPUT_CHARS)}
            </span>
            <Button icon={Languages} onClick={run} disabled={!canRun} loading={isLoading} className="ml-auto">
              Translate
            </Button>
          </div>
        </Card>

        <Card className="flex min-w-0 flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
            <h2 className="text-[15px] font-semibold text-fg">Translation ({languageName(resultLang)})</h2>
            <div className="flex items-center gap-1.5">
              <CopyButton text={shownText} label="Copy" />
              {speechSupported && (
                <Button
                  variant="outline"
                  size="sm"
                  icon={speaking ? Square : Volume2}
                  aria-pressed={speaking}
                  disabled={!shownText}
                  onClick={() => toggleSpeech(shownText, resultLang)}
                >
                  {speaking ? 'Stop' : 'Listen'}
                </Button>
              )}
            </div>
          </div>
          <div aria-live="polite" className="flex min-h-[18rem] flex-1 flex-col p-5">
            {output}
          </div>
        </Card>
      </div>

      <PrivacyNotice />

      <RecentTranslations onLoad={loadEntry} />
    </div>
  );
}

function RecentTranslations({ onLoad }: { onLoad: (entry: WebHistoryEntry) => void }) {
  const { entries, enabled } = useWebHistory();
  const now = Date.now();
  const shown = entries.slice(0, HISTORY_SHOWN);

  const clear = () => {
    if (window.confirm('Clear all recent translations saved in this browser?')) clearWebHistory();
  };

  return (
    <Card className="mt-6 overflow-hidden">
      <CardHeader
        title="Recent translations"
        description="Stays only in this browser. Never sent to Verba."
        actions={
          <Button variant="outline" size="sm" icon={Trash2} onClick={clear} disabled={entries.length === 0}>
            Clear
          </Button>
        }
      />
      <div className="border-b border-border px-5 py-3">
        <Switch label="Keep history in this browser" checked={enabled} onChange={setWebHistoryEnabled} />
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={History}
          title="No recent translations"
          description={enabled ? 'Translations you run appear here.' : 'History is off. Turn it on to keep recent translations.'}
        />
      ) : (
        <ul className="divide-y divide-border">
          {shown.map((entry) => (
            <li key={entry.id} className="flex items-center gap-2 px-3 py-1 sm:px-5">
              <button
                type="button"
                onClick={() => onLoad(entry)}
                className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-surface-2"
              >
                <span dir="auto" className="line-clamp-1 min-w-0 text-[14px] font-medium text-fg">
                  {entry.input}
                </span>
                <span dir="auto" className="line-clamp-1 min-w-0 text-[13px] text-muted">
                  {entry.output}
                </span>
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 text-[12px] text-subtle">
                  <span className="min-w-0 truncate">
                    {languageName(entry.from)} → {languageName(entry.to)}
                  </span>
                  <span aria-hidden>·</span>
                  <time dateTime={new Date(entry.at).toISOString()}>{timeAgo(entry.at, now)}</time>
                </span>
              </button>
              <IconButton icon={Trash2} label="Delete this translation" size="sm" onClick={() => removeWebHistory(entry.id)} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
