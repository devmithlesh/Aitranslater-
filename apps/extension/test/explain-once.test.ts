import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PendingExplain } from '../src/shared/explain';

const callApi = vi.hoisted(() => vi.fn());
vi.mock('../src/shared/messages', () => ({ callApi }));

import { explainOnce } from '../src/sidepanel/explainOnce';

const answer = (result: string) => ({ ok: true, data: { result, provider: 'gemini', latencyMs: 1 } });
let requestedAt = 0;

/** A new selection each time, so tests never share saved answers. */
function selection(text = 'Request Management System'): PendingExplain {
  requestedAt += 1;
  return { text, site: 'example.com', requestedAt };
}

describe('explainOnce', () => {
  beforeEach(() => {
    const store: Record<string, unknown> = {};
    callApi.mockReset();
    vi.stubGlobal('chrome', {
      storage: {
        session: {
          get: async (key: string) => ({ [key]: structuredClone(store[key]) }),
          set: async (items: Record<string, unknown>) => void Object.assign(store, structuredClone(items)),
        },
      },
    });
  });

  it('asks once per language: coming back to a language shows the saved answer', async () => {
    callApi.mockImplementation(async (_m: string, _p: string, body: { language: string }) => answer(body.language));
    const pending = selection();
    await explainOnce(pending, 'en');
    await explainOnce(pending, 'hi');
    expect(await explainOnce(pending, 'en')).toMatchObject({ ok: true, data: { result: 'en' } });
    expect(callApi).toHaveBeenCalledTimes(2);
  });

  it('shares a request that is still running, and keeps answers that finish together', async () => {
    callApi.mockImplementation(async (_m: string, _p: string, body: { language: string }) => answer(body.language));
    const pending = selection();
    await Promise.all([explainOnce(pending, 'en'), explainOnce(pending, 'en'), explainOnce(pending, 'hi')]);
    expect(callApi).toHaveBeenCalledTimes(2);
    await Promise.all([explainOnce(pending, 'en'), explainOnce(pending, 'hi')]);
    expect(callApi).toHaveBeenCalledTimes(2);
  });

  it('asks again for a new selection, and after an error', async () => {
    callApi.mockResolvedValueOnce({ ok: false, error: { code: 'NETWORK_ERROR', message: 'offline' } });
    callApi.mockResolvedValue(answer('done'));
    const pending = selection();
    expect((await explainOnce(pending, 'en')).ok).toBe(false);
    expect((await explainOnce(pending, 'en')).ok).toBe(true);
    await explainOnce(selection(), 'en');
    expect(callApi).toHaveBeenCalledTimes(3);
  });
});
