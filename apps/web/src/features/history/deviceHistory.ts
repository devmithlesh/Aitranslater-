import { useCallback, useEffect, useState } from 'react';

/**
 * Recent translations on the website, kept ONLY in this browser (localStorage). Never sent to the server.
 * The user can clear it or turn it off from the Translator page or Settings.
 */
const KEY = 'verba.translateHistory';
const ENABLED_KEY = 'verba.translateHistoryEnabled';
const LIMIT = 20;
const MAX_TEXT = 4000;
const EVENT = 'verba-history-change';

export interface WebHistoryEntry {
  id: string;
  input: string;
  output: string;
  from: string;
  to: string;
  at: number;
}

function isEntry(value: unknown): value is WebHistoryEntry {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return ['id', 'input', 'output', 'from', 'to'].every((k) => typeof v[k] === 'string') && typeof v.at === 'number' && Number.isFinite(v.at);
}

/** crypto.randomUUID is missing on plain-http pages; any unique string will do for a list key. */
function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

function read(): WebHistoryEntry[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isEntry) : [];
  } catch {
    return [];
  }
}

function write(list: WebHistoryEntry[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Storage full or blocked: history is a convenience only.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function isWebHistoryEnabled(): boolean {
  try {
    return localStorage.getItem(ENABLED_KEY) !== 'false';
  } catch {
    return false;
  }
}

export function setWebHistoryEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(ENABLED_KEY, String(enabled));
  } catch {
    // Keeps the previous choice.
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Adds a translation to the top (newest first). The same input, languages and output are not repeated. */
export function addWebHistory(entry: Omit<WebHistoryEntry, 'id' | 'at'>): void {
  if (!isWebHistoryEnabled()) return;
  const input = entry.input.trim().slice(0, MAX_TEXT);
  const output = entry.output.trim().slice(0, MAX_TEXT);
  if (!input || !output) return;
  const same = (e: WebHistoryEntry) => e.input === input && e.output === output && e.from === entry.from && e.to === entry.to;
  write([{ ...entry, input, output, id: newId(), at: Date.now() }, ...read().filter((e) => !same(e))].slice(0, LIMIT));
}

export function removeWebHistory(id: string): void {
  write(read().filter((e) => e.id !== id));
}

export function clearWebHistory(): void {
  write([]);
}

/** Live list and on/off switch; follows changes from other tabs too. */
export function useWebHistory(): { entries: WebHistoryEntry[]; enabled: boolean } {
  const [state, setState] = useState(() => ({ entries: read(), enabled: isWebHistoryEnabled() }));
  const refresh = useCallback(() => setState({ entries: read(), enabled: isWebHistoryEnabled() }), []);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY || e.key === ENABLED_KEY) refresh();
    };
    window.addEventListener(EVENT, refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(EVENT, refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, [refresh]);
  return state;
}
