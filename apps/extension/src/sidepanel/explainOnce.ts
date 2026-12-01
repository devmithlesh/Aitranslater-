import type { ExplainLanguage, ExplainRequest, ExplainResponse } from '@verba/shared';
import { isRecord } from '../lib/guards';
import type { PendingExplain } from '../shared/explain';
import { callApi, type Result } from '../shared/messages';

/**
 * Each explanation costs a credit, so one selection is explained at most once per language. Answers are kept
 * in chrome.storage.session (cleared when the browser closes): switching back to a language, or closing and
 * reopening the side panel, shows the saved answer. Only the latest selection is kept. Errors are not saved.
 */
export const EXPLAIN_RESULTS_KEY = 'verba.explainResults';

interface SavedResults {
  requestedAt: number;
  byLanguage: Record<string, ExplainResponse>;
}

/** Requests on their way, so switching away and back does not ask (and pay) twice. */
const inFlight = new Map<string, Promise<Result<ExplainResponse>>>();
/** Saves run one at a time, so two languages finishing together do not overwrite each other. */
let saving: Promise<void> = Promise.resolve();

async function readSaved(requestedAt: number): Promise<SavedResults> {
  try {
    const value: unknown = (await chrome.storage.session.get(EXPLAIN_RESULTS_KEY))[EXPLAIN_RESULTS_KEY];
    if (isRecord(value) && value.requestedAt === requestedAt && isRecord(value.byLanguage)) {
      return { requestedAt, byLanguage: value.byLanguage as Record<string, ExplainResponse> };
    }
  } catch {
    // Session storage unavailable: ask again.
  }
  return { requestedAt, byLanguage: {} };
}

function save(requestedAt: number, language: ExplainLanguage, data: ExplainResponse): Promise<void> {
  saving = saving.then(async () => {
    try {
      const saved = await readSaved(requestedAt);
      saved.byLanguage[language] = data;
      await chrome.storage.session.set({ [EXPLAIN_RESULTS_KEY]: saved });
    } catch {
      // Saving only avoids a repeat; the answer is still shown.
    }
  });
  return saving;
}

async function load(pending: PendingExplain, language: ExplainLanguage): Promise<Result<ExplainResponse>> {
  const saved = (await readSaved(pending.requestedAt)).byLanguage[language];
  if (saved && typeof saved.result === 'string') return { ok: true, data: saved };

  const body: ExplainRequest = { text: pending.text, language };
  const res = await callApi<ExplainResponse>('POST', '/explain', body);
  if (res.ok) await save(pending.requestedAt, language, res.data);
  return res;
}

export function explainOnce(pending: PendingExplain, language: ExplainLanguage): Promise<Result<ExplainResponse>> {
  const key = `${pending.requestedAt}|${language}`;
  const running = inFlight.get(key);
  if (running) return running;
  const request = load(pending, language).finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return request;
}
