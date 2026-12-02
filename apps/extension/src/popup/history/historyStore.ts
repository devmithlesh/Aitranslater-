import { useCallback, useEffect, useState } from 'react';

/**
 * History and Saved, kept ONLY on this device (chrome.storage.local). Nothing here is ever sent to the
 * Verba server. The user can turn it off or clear it at any time (Settings, or the History panel).
 */
export const HISTORY_KEY = 'verba.history';
export const HISTORY_ENABLED_KEY = 'verba.historyEnabled';
/** Unsaved entries kept; saved ones are never dropped by this limit. */
export const HISTORY_LIMIT = 50;
/** Longest text kept per field, so storage stays small. */
const MAX_TEXT = 4000;

export type HistoryKind = 'translate' | 'ask' | 'reply';

export interface HistoryEntry {
  id: string;
  kind: HistoryKind;
  input: string;
  output: string;
  /** Translate only: the languages used. */
  from?: string;
  to?: string;
  at: number;
  saved: boolean;
}

export type NewHistoryEntry = Pick<HistoryEntry, 'kind' | 'input' | 'output' | 'from' | 'to'>;

function isEntry(value: unknown): value is HistoryEntry {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'string' &&
    (v.kind === 'translate' || v.kind === 'ask' || v.kind === 'reply') &&
    typeof v.input === 'string' &&
    typeof v.output === 'string' &&
    typeof v.at === 'number' &&
    typeof v.saved === 'boolean'
  );
}

export async function readHistory(): Promise<HistoryEntry[]> {
  try {
    const value: unknown = (await chrome.storage.local.get(HISTORY_KEY))[HISTORY_KEY];
    return Array.isArray(value) ? value.filter(isEntry) : [];
  } catch {
    return [];
  }
}

export async function isHistoryEnabled(): Promise<boolean> {
  try {
    return (await chrome.storage.local.get(HISTORY_ENABLED_KEY))[HISTORY_ENABLED_KEY] !== false;
  } catch {
    return false;
  }
}

/** Writes run one at a time, so two quick additions never overwrite each other. */
let queue: Promise<unknown> = Promise.resolve();
function update(change: (list: HistoryEntry[]) => HistoryEntry[]): Promise<void> {
  const next = queue.then(async () => {
    const list = change(await readHistory());
    await chrome.storage.local.set({ [HISTORY_KEY]: list });
  });
  queue = next.catch(() => undefined);
  return next.catch(() => undefined);
}

/** Keeps the newest unsaved entries up to the limit; saved ones always stay. */
function trim(list: HistoryEntry[]): HistoryEntry[] {
  let unsaved = 0;
  return list.filter((entry) => entry.saved || ++unsaved <= HISTORY_LIMIT);
}

/** Adds a result to the top. Does nothing when history is off. The same input and output is not added twice. */
/** `saved: true` adds it already starred, in the same write (no gap where a second click can undo it). */
export async function addHistoryEntry(entry: NewHistoryEntry, options: { saved?: boolean } = {}): Promise<void> {
  const input = entry.input.trim().slice(0, MAX_TEXT);
  const output = entry.output.trim().slice(0, MAX_TEXT);
  if (!input || !output || !(await isHistoryEnabled())) return;
  await update((list) => {
    // The same text translated into two languages is two entries, even when the output looks the same.
    const same = (e: HistoryEntry) =>
      e.kind === entry.kind && e.input === input && e.output === output && e.from === entry.from && e.to === entry.to;
    const keptSaved = list.some((e) => same(e) && e.saved);
    const fresh: HistoryEntry = {
      id: crypto.randomUUID(),
      kind: entry.kind,
      input,
      output,
      from: entry.from,
      to: entry.to,
      at: Date.now(),
      saved: keptSaved || options.saved === true,
    };
    return trim([fresh, ...list.filter((e) => !same(e))]);
  });
}

export function setSaved(id: string, saved: boolean): Promise<void> {
  return update((list) => trim(list.map((e) => (e.id === id ? { ...e, saved } : e))));
}

export function removeHistoryEntry(id: string): Promise<void> {
  return update((list) => list.filter((e) => e.id !== id));
}

/** Clears everything, or only the unsaved entries when `keepSaved` is true. */
export function clearHistory(keepSaved = false): Promise<void> {
  return update((list) => (keepSaved ? list.filter((e) => e.saved) : []));
}

export async function setHistoryEnabled(enabled: boolean): Promise<void> {
  try {
    await chrome.storage.local.set({ [HISTORY_ENABLED_KEY]: enabled });
  } catch {
    // Keeps the previous choice.
  }
}

export interface HistoryState {
  entries: HistoryEntry[];
  enabled: boolean;
  loaded: boolean;
}

/** Live view of the history and the on/off switch; updates when any Verba page changes them. */
export function useHistory(): HistoryState {
  // Starts as off until the real setting is read, so a Save star never flashes for someone who turned history off.
  const [state, setState] = useState<HistoryState>({ entries: [], enabled: false, loaded: false });

  const load = useCallback(async () => {
    const [entries, enabled] = await Promise.all([readHistory(), isHistoryEnabled()]);
    setState({ entries, enabled, loaded: true });
  }, []);

  useEffect(() => {
    void load();
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && (HISTORY_KEY in changes || HISTORY_ENABLED_KEY in changes)) void load();
    };
    try {
      chrome.storage.onChanged.addListener(onChanged);
    } catch {
      return undefined;
    }
    return () => {
      try {
        chrome.storage.onChanged.removeListener(onChanged);
      } catch {
        // Page closing.
      }
    };
  }, [load]);

  return state;
}

/**
 * Asks the Translate or Ask AI view to load a history entry back into its box. `nonce` changes on every
 * request, so opening the same entry twice still works. Loading never starts a request by itself.
 */
/** Nonces already loaded into a view. Module level, so a view that re-mounts never loads an old request again. */
const handledRestores = new Set<number>();

/** True the first time a restore request is seen; false for any request already handled. */
export function claimRestore(nonce: number): boolean {
  if (handledRestores.has(nonce)) return false;
  handledRestores.add(nonce);
  return true;
}

export interface RestoreRequest {
  input: string;
  /** Translate only. */
  from?: string;
  to?: string;
  nonce: number;
}
