import { languageName } from '@verba/shared';
import { ArrowLeft, Languages, MessageSquareReply, Sparkles, Star, Trash2, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Switch } from '../../components/ui/Switch';
import { IconButton } from '../../components/ui/Button';
import { cn } from '../../components/ui/cn';
import {
  clearHistory,
  removeHistoryEntry,
  setHistoryEnabled,
  setSaved,
  useHistory,
  type HistoryEntry,
  type HistoryKind,
} from './historyStore';

export interface HistoryPanelProps {
  mode: 'history' | 'saved';
  onClose: () => void;
  /** For replies, resolves true when the reply was copied. */
  onOpen: (entry: HistoryEntry) => Promise<boolean> | void;
}

const kindIcon: Record<HistoryKind, LucideIcon> = {
  translate: Languages,
  ask: Sparkles,
  reply: MessageSquareReply,
};

const kindLabel: Record<HistoryKind, string> = {
  translate: 'Translation',
  ask: 'Ask AI',
  reply: 'Reply',
};

/** "just now", "5 min ago", "3 h ago", "2 d ago", or a date for older entries. */
function timeAgo(at: number, now: number = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 45) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d ago`;
  return new Date(at).toLocaleDateString();
}

export function HistoryPanel({ mode, onClose, onOpen }: HistoryPanelProps) {
  const { entries, enabled, loaded } = useHistory();
  const [note, setNote] = useState<string | null>(null);
  const noteTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(noteTimer.current), []);

  const isHistory = mode === 'history';
  const list = isHistory ? entries : entries.filter((entry) => entry.saved);

  async function handleOpen(entry: HistoryEntry) {
    const result = await onOpen(entry);
    if (entry.kind !== 'reply') return;
    setNote(result ? 'Reply copied' : 'Could not copy. Try again.');
    window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => setNote(null), 2000);
  }

  function handleClear() {
    if (!window.confirm('Clear history on this device? Saved items stay.')) return;
    void clearHistory(true);
  }

  return (
    <section aria-label={isHistory ? 'History' : 'Saved'} className="min-w-0 space-y-3 p-4">
      <div className="flex items-center gap-2">
        <IconButton icon={ArrowLeft} label="Back" size="sm" onClick={onClose} />
        <h2 className="text-[14px] font-semibold tracking-tight">{isHistory ? 'History' : 'Saved'}</h2>
        {isHistory && (
          <button
            type="button"
            onClick={handleClear}
            disabled={entries.length === 0}
            className="ml-auto inline-flex h-6 items-center rounded-md border border-border bg-surface px-2 text-[11.5px] font-medium text-muted shadow-card transition hover:border-border-strong hover:text-fg disabled:pointer-events-none disabled:opacity-40"
          >
            Clear
          </button>
        )}
      </div>

      {isHistory && (
        <div className="rounded-xl border border-border bg-surface p-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-fg">Keep history on this device</span>
            <Switch
              label="Keep history on this device"
              checked={enabled}
              onChange={(checked) => void setHistoryEnabled(checked)}
            />
          </div>
          <p className="mt-1 text-[11.5px] text-subtle">Stays only in this browser. Never sent to Verba.</p>
        </div>
      )}

      {note && (
        <p role="status" className="text-[12px] font-medium text-success">
          {note}
        </p>
      )}

      {!loaded && (
        <div className="space-y-2" aria-label="Loading">
          <div className="skeleton h-14 rounded-xl" />
          <div className="skeleton h-14 rounded-xl" />
          <div className="skeleton h-14 rounded-xl" />
        </div>
      )}

      {loaded && list.length === 0 && (
        <p className="rounded-xl border border-dashed border-border-strong px-4 py-6 text-center text-[12.5px] leading-5 text-muted">
          {isHistory
            ? enabled
              ? 'No history yet. Your translations and answers show up here.'
              : 'History is off.'
            : 'Nothing saved yet. Tap the star on a result to keep it here.'}
        </p>
      )}

      {loaded && list.length > 0 && (
        <ul className="space-y-2">
          {list.map((entry) => (
            <HistoryRow key={entry.id} entry={entry} onOpen={handleOpen} />
          ))}
        </ul>
      )}
    </section>
  );
}

function HistoryRow({ entry, onOpen }: { entry: HistoryEntry; onOpen: (entry: HistoryEntry) => void }) {
  const Icon = kindIcon[entry.kind];
  const meta =
    entry.kind === 'translate' && entry.from && entry.to
      ? `${languageName(entry.from)} → ${languageName(entry.to)}`
      : kindLabel[entry.kind];

  return (
    <li className="flex items-start gap-1.5 rounded-xl border border-border bg-surface p-2.5 shadow-card transition-colors hover:border-border-strong">
      <button
        type="button"
        onClick={() => onOpen(entry)}
        className="flex min-w-0 flex-1 items-start gap-2.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
      >
        <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
          <Icon size={14} strokeWidth={2} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-1 block text-[12.5px] font-medium text-fg">{entry.input}</span>
          <span className="line-clamp-2 mt-0.5 block text-[12px] leading-4 text-muted">{entry.output}</span>
          <span className="mt-1 block truncate text-[11px] text-subtle">
            {meta} · {timeAgo(entry.at)}
          </span>
        </span>
      </button>

      <div className="flex shrink-0 flex-col items-center gap-0.5">
        <button
          type="button"
          onClick={() => void setSaved(entry.id, !entry.saved)}
          aria-label={entry.saved ? 'Remove from saved' : 'Save'}
          aria-pressed={entry.saved}
          title={entry.saved ? 'Remove from saved' : 'Save'}
          className={cn(
            'inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors',
            entry.saved ? 'text-warning hover:bg-warning-soft' : 'text-subtle hover:bg-surface-2 hover:text-fg',
          )}
        >
          <Star size={14} strokeWidth={2} aria-hidden fill={entry.saved ? 'currentColor' : 'none'} />
        </button>
        <button
          type="button"
          onClick={() => void removeHistoryEntry(entry.id)}
          aria-label="Delete"
          title="Delete"
          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-subtle transition-colors hover:bg-danger-soft hover:text-danger"
        >
          <Trash2 size={14} strokeWidth={2} aria-hidden />
        </button>
      </div>
    </li>
  );
}
