import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HISTORY_LIMIT,
  addHistoryEntry,
  clearHistory,
  readHistory,
  removeHistoryEntry,
  setHistoryEnabled,
  setSaved,
} from '../src/popup/history/historyStore';
import { applyTheme, isTheme } from '../src/lib/theme';

let store: Record<string, unknown>;

beforeEach(() => {
  store = {};
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: async (key: string) => ({ [key]: structuredClone(store[key]) }),
        set: async (items: Record<string, unknown>) => void Object.assign(store, structuredClone(items)),
      },
    },
  });
});

const translate = (input: string, output = `${input} (en)`) => ({ kind: 'translate' as const, input, output, from: 'hi', to: 'en' });

describe('device-only history', () => {
  it('adds newest first and skips empty results', async () => {
    await addHistoryEntry(translate('pehla'));
    await addHistoryEntry(translate('doosra'));
    await addHistoryEntry({ kind: 'ask', input: 'question', output: '   ' });
    expect((await readHistory()).map((e) => e.input)).toEqual(['doosra', 'pehla']);
  });

  it('moves a repeated result to the top instead of adding it twice, keeping its star', async () => {
    await addHistoryEntry(translate('same'));
    const [first] = await readHistory();
    await setSaved(first!.id, true);
    await addHistoryEntry(translate('other'));
    await addHistoryEntry(translate('same'));
    const list = await readHistory();
    expect(list.map((e) => e.input)).toEqual(['same', 'other']);
    expect(list[0]!.saved).toBe(true);
  });

  it('keeps only the newest unsaved entries, but never drops saved ones', async () => {
    await addHistoryEntry(translate('keep me'));
    await setSaved((await readHistory())[0]!.id, true);
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) await addHistoryEntry(translate(`t${i}`));
    const list = await readHistory();
    expect(list.filter((e) => !e.saved)).toHaveLength(HISTORY_LIMIT);
    expect(list.some((e) => e.input === 'keep me')).toBe(true);
  });

  it('records nothing while history is turned off', async () => {
    await setHistoryEnabled(false);
    await addHistoryEntry(translate('private'));
    expect(await readHistory()).toEqual([]);
  });

  it('removes one entry, clears unsaved ones, or clears all', async () => {
    await addHistoryEntry(translate('a'));
    await addHistoryEntry(translate('b'));
    await addHistoryEntry(translate('c'));
    const [c, b] = await readHistory();
    await setSaved(b!.id, true);
    await removeHistoryEntry(c!.id);
    await clearHistory(true);
    expect((await readHistory()).map((e) => e.input)).toEqual(['b']);
    await clearHistory();
    expect(await readHistory()).toEqual([]);
  });

  it('survives two additions at the same moment', async () => {
    await Promise.all([addHistoryEntry(translate('x')), addHistoryEntry(translate('y'))]);
    expect(await readHistory()).toHaveLength(2);
  });
});

describe('theme', () => {
  it('sets data-theme for light and dark, and removes it for system', () => {
    applyTheme('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    applyTheme('system');
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(isTheme('light')).toBe(true);
    expect(isTheme('neon')).toBe(false);
  });
});
