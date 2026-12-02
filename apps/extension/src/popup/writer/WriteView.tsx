import {
  WRITE_IMAGE_MAX_COUNT,
  WRITE_PROMPT_MAX_LENGTH,
  type CreditStatus,
  type UserSettings,
  type WriteRequest,
  type WriteResponse,
} from '@verba/shared';
import { Check, Copy, CornerDownLeft, Eraser, ExternalLink, ImagePlus, KeyRound, Sparkles, Square, Star, Volume2, X, type LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type ClipboardEvent } from 'react';
import { localError } from '../../components/errors';
import { LanguageSelect } from '../../components/LanguageSelect';
import { openDashboard } from '../../components/navigation';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { cn } from '../../components/ui/cn';
import { copyToClipboard } from '../../components/ui/CopyButton';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { Skeleton } from '../../components/ui/Spinner';
import { callApi, type ExtensionError } from '../../shared/messages';
import { CreditLimitNotice, CreditsLine, readResetsAt } from '../translator/CreditsLine';
import { useCredits } from '../translator/useCredits';
import { MicButton, SpeechNotice } from '../shared/MicButton';
import { imagesFromClipboard, prepareImage, type AttachedImage } from '../shared/imageAttach';
import { useSpeak } from '../shared/useSpeak';
import { useSpeechInput } from '../shared/speech';
import { useFieldInsert } from '../shared/useFieldInsert';
import { addHistoryEntry, claimRestore, setSaved, useHistory, type RestoreRequest } from '../history/historyStore';
import { WRITE_TEMPLATES, type WriteTemplate } from './templates';

const DEFAULT_LANG = 'en';
const NO_FAVORITES: readonly string[] = [];
const SECTION_LABEL = 'text-[11px] font-semibold uppercase tracking-wide text-subtle';
const ICON_BUTTON =
  'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:pointer-events-none disabled:opacity-50';

interface Written {
  /** The request that produced this result. "Ask again" re-runs it. */
  request: WriteRequest;
  text: string;
}

type View =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error'; error: ExtensionError; credits?: CreditStatus | null }
  | { kind: 'done'; written: Written };

export interface WriteViewProps {
  settings: UserSettings | null;
  /** False while another tab is showing: the microphone must not keep typing into a box nobody can see. */
  active?: boolean;
  /** Loads a history entry back into the box. Never sends it. */
  restore?: RestoreRequest;
}

/** History text for an Ask answer. Pictures show as "[picture]" so the entry still says what was asked. */
function historyInput(request: WriteRequest): string {
  const question = request.prompt.trim();
  if ((request.images?.length ?? 0) === 0) return question;
  return question ? `[picture] ${question}` : '[picture]';
}

/** Icon-only copy button. Shows a check for a moment after copying. */
function CopyAction({ text }: { text: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    if (state === 'idle') return;
    const t = setTimeout(() => setState('idle'), 1600);
    return () => clearTimeout(t);
  }, [state]);

  const label = state === 'failed' ? 'Copy failed' : state === 'copied' ? 'Copied' : 'Copy answer';
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={ICON_BUTTON}
      onClick={async () => setState((await copyToClipboard(text)) ? 'copied' : 'failed')}
    >
      {state === 'copied' ? <Check size={14} className="text-success" aria-hidden /> : <Copy size={14} aria-hidden />}
    </button>
  );
}

/** Icon-only toggle used for Listen and Save. */
function ToggleAction({
  icon: Icon,
  label,
  pressed,
  onClick,
  filled,
  brand,
}: {
  icon: LucideIcon;
  label: string;
  pressed: boolean;
  onClick: () => void;
  filled?: boolean;
  brand?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(ICON_BUTTON, pressed && brand && 'text-brand hover:text-brand')}
    >
      <Icon size={14} aria-hidden fill={filled ? 'currentColor' : 'none'} />
    </button>
  );
}

/** Ask anything: answers questions or writes content (a letter, an application, a message), and can insert it into the page. */
export function WriteView({ settings, active = true, restore }: WriteViewProps) {
  const favorites = settings?.favoriteLanguages ?? NO_FAVORITES;
  const uid = useId();
  const promptId = `${uid}-prompt`;
  const langId = `${uid}-lang`;

  const [prompt, setPrompt] = useState('');
  /** Screenshots pasted with Ctrl+V. The AI reads them together with the question. */
  const [images, setImages] = useState<AttachedImage[]>([]);
  const [attachNote, setAttachNote] = useState<string | null>(null);
  // Write always starts in English, whatever the translator's target language is.
  const [lang, setLang] = useState(DEFAULT_LANG);
  const { field, inserting, insertError, insert, clearInsertError } = useFieldInsert();
  const [view, setView] = useState<View>({ kind: 'idle' });
  const [dashboardFailed, setDashboardFailed] = useState(false);
  /** What the last successful answer used ("question|language"). Ask stays off until one of them changes. */
  const [ranKey, setRanKey] = useState('');
  // Spoken Hindi, English or Hinglish is all written in Latin letters by the English (India) recognizer.
  const speech = useSpeechInput('en', setPrompt);
  const speak = useSpeak();
  const { credits, refresh: refreshCredits } = useCredits();
  const history = useHistory();

  const stopSpeech = speech.abort;
  const stopReading = speak.stop;
  useEffect(() => {
    if (!active) {
      stopSpeech();
      stopReading();
    }
  }, [active, stopSpeech, stopReading]);

  /** Latest request id. Responses to older requests are ignored. */
  const requestSeq = useRef(0);

  const trimmed = prompt.trim();
  const tooLong = prompt.length > WRITE_PROMPT_MAX_LENGTH;
  const currentKey = `${trimmed}|${lang}|${images.map((entry) => entry.id).join(',')}`;
  // Asking the same thing again would only spend another credit for the same answer.
  const canWrite = (trimmed.length > 0 || images.length > 0) && !tooLong && view.kind !== 'loading' && !(view.kind === 'done' && currentKey === ranKey);

  const run = useCallback(
    async (request: WriteRequest, ranFor: string) => {
      const seq = ++requestSeq.current;
      setView({ kind: 'loading' });
      clearInsertError();
      stopReading();
      const res = await callApi<WriteResponse>('POST', '/write', request);
      if (!res.ok && res.error.code === 'CREDIT_LIMIT_REACHED') {
        // Wait for the fresh counter so the notice can show the reset time.
        const fresh = await refreshCredits();
        if (seq === requestSeq.current) setView({ kind: 'error', error: res.error, credits: fresh });
        return;
      }
      // Every other attempt also refreshes the counter, without holding up the result.
      void refreshCredits();
      if (seq !== requestSeq.current) return;
      if (!res.ok) {
        setView({ kind: 'error', error: res.error });
        return;
      }
      const text = typeof res.data.result === 'string' ? res.data.result.trim() : '';
      if (text === '') {
        setView({ kind: 'error', error: localError('No answer came back. Try again.') });
        return;
      }
      setRanKey(ranFor);
      setView({ kind: 'done', written: { request, text } });
      void addHistoryEntry({ kind: 'ask', input: historyInput(request), output: text });
    },
    [refreshCredits, clearInsertError, stopReading],
  );

  /** Starts fresh: empties the box, drops the answer and ignores any request still in flight. */
  function clearAll() {
    speech.abort();
    stopReading();
    requestSeq.current++;
    setPrompt('');
    setImages([]);
    setAttachNote(null);
    setView({ kind: 'idle' });
    setRanKey('');
    clearInsertError();
  }

  /** Loads a history entry into the box for editing. Only a new nonce restores; it never sends. */
  useEffect(() => {
    if (!restore || !claimRestore(restore.nonce)) return;
    stopSpeech();
    stopReading();
    requestSeq.current++;
    setPrompt(restore.input.replace(/^\[picture\]\s*/, ''));
    setImages([]);
    setAttachNote(null);
    setView({ kind: 'idle' });
    setRanKey('');
    clearInsertError();
    // Keyed on the nonce alone: the same entry opened twice must restore twice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restore?.nonce]);

  /** Fills the box with a starter prompt for the user to edit. Does not submit. */
  function applyTemplate(template: WriteTemplate) {
    speech.abort();
    setPrompt(template.prompt);
    requestAnimationFrame(() => {
      const box = document.getElementById(promptId) as HTMLTextAreaElement | null;
      if (!box) return;
      box.focus();
      box.setSelectionRange(box.value.length, box.value.length);
    });
  }

  function submit() {
    if (!canWrite) return;
    speech.abort();
    const request: WriteRequest = { prompt: trimmed, targetLang: lang };
    if (images.length > 0) request.images = images.map((entry) => entry.image);
    void run(request, currentKey);
  }

  async function onPaste(event: ClipboardEvent<HTMLDivElement>) {
    const files = imagesFromClipboard(event.clipboardData);
    if (files.length === 0) return;
    // A pasted picture is not text: keep it out of the box.
    event.preventDefault();
    setAttachNote(null);
    const room = WRITE_IMAGE_MAX_COUNT - images.length;
    if (room <= 0) {
      setAttachNote(`You can add up to ${WRITE_IMAGE_MAX_COUNT} pictures.`);
      return;
    }
    const take = files.slice(0, room);
    const prepared = await Promise.all(take.map((file) => prepareImage(file)));
    const ok = prepared.filter((entry): entry is AttachedImage => entry !== null);
    if (ok.length < take.length) setAttachNote('That picture could not be read or is too large.');
    else if (files.length > room) setAttachNote(`Only ${WRITE_IMAGE_MAX_COUNT} pictures fit. The rest were left out.`);
    if (ok.length > 0) setImages((prev) => [...prev, ...ok].slice(0, WRITE_IMAGE_MAX_COUNT));
  }

  async function openProviders() {
    const res = await openDashboard('/settings/providers');
    setDashboardFailed(!res.ok);
  }

  const done = view.kind === 'done' ? view.written : null;
  const doneInput = done ? historyInput(done.request) : '';
  /** The history entry for the answer on screen, if it was kept. */
  const savedEntry = done
    ? history.entries.find((entry) => entry.kind === 'ask' && entry.input === doneInput && entry.output === done.text)
    : undefined;

  async function toggleSave() {
    if (!done) return;
    if (savedEntry) {
      await setSaved(savedEntry.id, !savedEntry.saved);
      return;
    }
    // Not in history yet (for example it was trimmed away): add it, then keep it saved.
    await addHistoryEntry({ kind: 'ask', input: doneInput, output: done.text }, { saved: true });
  }

  return (
    <div className="min-w-0 space-y-3" onPaste={(e) => void onPaste(e)}>
      <div className="flex min-h-4 items-center justify-between gap-2">
        <label htmlFor={promptId} className="min-w-0 flex-1 text-[12.5px] font-semibold text-fg">
          Ask Verba anything
        </label>
        <CreditsLine credits={credits} />
      </div>

      <div>
        <div
          className={cn(
            'min-w-0 rounded-2xl border bg-surface shadow-card transition-colors',
            'focus-within:ring-2 focus-within:ring-brand/20',
            tooLong ? 'border-danger/60' : 'border-border focus-within:border-brand/50',
          )}
        >
          <textarea
            id={promptId}
            value={prompt}
            rows={3}
            maxLength={WRITE_PROMPT_MAX_LENGTH}
            autoFocus
            placeholder="Ask a question, or tell Verba what to write. You can also paste a screenshot (Ctrl+V)."
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                submit();
              }
            }}
            className="block w-full min-w-0 resize-none bg-transparent px-3 pb-2 pt-3 text-[13px] leading-5 text-fg placeholder:text-subtle focus:outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
          />
          {images.length > 0 && (
            <ul className="flex flex-wrap gap-2 px-3 pb-2" aria-label="Attached pictures">
              {images.map((entry, index) => (
                <li key={entry.id} className="relative">
                  <img
                    src={entry.preview}
                    alt={`Attached picture ${index + 1}`}
                    className="h-14 w-14 rounded-lg border border-border object-cover"
                  />
                  <button
                    type="button"
                    aria-label={`Remove picture ${index + 1}`}
                    onClick={() => setImages((prev) => prev.filter((other) => other.id !== entry.id))}
                    className="absolute -right-1.5 -top-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-fg text-bg shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                  >
                    <X size={10} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex items-center gap-1.5 border-t border-border/70 px-2 py-1.5">
            <MicButton speech={speech} getBase={() => prompt} disabled={view.kind === 'loading'} />
            {(prompt.length > 0 || images.length > 0 || view.kind !== 'idle') && (
              <button type="button" aria-label="Clear" title="Clear" onClick={clearAll} className={ICON_BUTTON}>
                <Eraser size={14} aria-hidden />
              </button>
            )}
            <span className="flex min-w-0 items-center gap-1 text-[11px] text-subtle">
              <ImagePlus size={12} aria-hidden className="shrink-0" />
              <span className="truncate">Paste a screenshot</span>
            </span>
            <span className={cn('ml-auto shrink-0 text-[11px] tabular-nums', tooLong ? 'text-danger' : 'text-subtle')}>
              {prompt.length.toLocaleString()} / {WRITE_PROMPT_MAX_LENGTH.toLocaleString()}
            </span>
          </div>
        </div>
        {attachNote && <p className="mt-1.5 text-[11.5px] text-danger">{attachNote}</p>}
      </div>

      {prompt.trim() === '' && images.length === 0 && view.kind === 'idle' && (
        <div className="min-w-0">
          <p className={SECTION_LABEL}>Try one of these</p>
          <div role="group" aria-label="Quick start templates" className="mt-1.5 flex flex-wrap gap-1.5">
            {WRITE_TEMPLATES.map((template) => (
              <button
                key={template.id}
                type="button"
                onClick={() => applyTemplate(template)}
                className="inline-flex h-7 items-center rounded-full border border-border bg-surface px-2.5 text-[11.5px] font-medium text-muted transition-colors hover:border-border-strong hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
              >
                {template.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="min-w-0">
        <label htmlFor={langId} className={cn(SECTION_LABEL, 'mb-1.5 block')}>
          Answer in
        </label>
        <LanguageSelect id={langId} label="Answer in" value={lang} onChange={setLang} favorites={favorites} className="w-full" />
      </div>

      <div className="space-y-1.5">
        <Button icon={Sparkles} fullWidth loading={view.kind === 'loading'} disabled={!canWrite} onClick={submit}>
          Ask
          <span aria-hidden className="ml-auto rounded-md bg-white/15 px-1.5 py-0.5 text-[10.5px] font-medium">
            Ctrl + Enter
          </span>
        </Button>
        <SpeechNotice speech={speech} />
      </div>

      <div aria-live="polite" className="min-w-0 space-y-3">
        {view.kind === 'loading' && (
          <div className="space-y-2">
            <span className="sr-only">Thinking</span>
            <Skeleton className="h-24 w-full" />
          </div>
        )}

        {view.kind === 'error' && view.error.code === 'NO_PROVIDER_CONFIGURED' && (
          <div role="alert" className="flex gap-2.5 rounded-xl border border-danger/20 bg-danger-soft p-3 text-fg animate-fade-in">
            <KeyRound size={16} className="mt-0.5 shrink-0 text-danger" aria-hidden />
            <div className="min-w-0 flex-1 text-[12.5px]">
              <p className="font-medium">Verba AI isn't set up on this server yet.</p>
              <p className="mt-0.5 text-muted">Please let the Verba admin know. Admins: add an AI key in the dashboard.</p>
              <Button variant="outline" size="sm" icon={ExternalLink} className="mt-2" onClick={() => void openProviders()}>
                Admin: AI provider settings
              </Button>
              {dashboardFailed && <p className="mt-1 text-danger">Could not open that page. Try again.</p>}
            </div>
          </div>
        )}

        {view.kind === 'error' && view.error.code === 'CREDIT_LIMIT_REACHED' && (
          <CreditLimitNotice
            limit={view.credits?.limit ?? null}
            resetsAt={view.credits?.resetsAt ?? readResetsAt(view.error.details)}
          />
        )}

        {view.kind === 'error' && view.error.code !== 'NO_PROVIDER_CONFIGURED' && view.error.code !== 'CREDIT_LIMIT_REACHED' && (
          <ErrorMessage error={view.error} onRetry={submit} compact />
        )}

        {done && (
          <section aria-label="Written text" className="animate-slide-up min-w-0 space-y-3">
            <Card padding="sm">
              <div className="flex items-center justify-between gap-2">
                <span className={SECTION_LABEL}>Answer</span>
                <div className="flex items-center gap-0.5">
                  <CopyAction text={done.text} />
                  {speak.supported && (
                    <ToggleAction
                      icon={speak.speaking ? Square : Volume2}
                      label={speak.speaking ? 'Stop reading' : 'Listen to the answer'}
                      pressed={speak.speaking}
                      onClick={() => speak.toggle(done.text, done.request.targetLang ?? DEFAULT_LANG)}
                    />
                  )}
                  {history.enabled && (
                    <ToggleAction
                      icon={Star}
                      label={savedEntry?.saved ? 'Remove from saved' : 'Save answer'}
                      pressed={savedEntry?.saved === true}
                      filled={savedEntry?.saved === true}
                      brand
                      onClick={() => void toggleSave()}
                    />
                  )}
                </div>
              </div>
              <div className="mt-2 max-h-60 select-text overflow-auto whitespace-pre-wrap break-words text-[13.5px] leading-6 text-fg">
                {done.text}
              </div>
            </Card>

            {field && (
              <Button icon={CornerDownLeft} fullWidth loading={inserting} disabled={inserting} onClick={() => void insert(done.text)}>
                Insert
              </Button>
            )}
            {insertError && (
              <p role="alert" className="break-words text-[12px] text-danger">
                {insertError}
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
