import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTH, createHarness, createUserAccount, type Harness, jsonResponse, mockFetch, unexpectedUrl } from './helpers';

const GEMINI_KEY = 'gem-explain-key-abcdef';
const GUEST = { 'X-Verba-Guest': 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' };
const as = (token: string) => ({ Authorization: `Bearer ${token}` });

function mockGemini(status = 200) {
  return mockFetch((url) => {
    if (!url.includes('generativelanguage.googleapis.com')) return unexpectedUrl(url);
    return status === 200
      ? jsonResponse({ candidates: [{ content: { parts: [{ text: 'A simple explanation.' }] }, finishReason: 'STOP' }] })
      : jsonResponse({ error: { message: 'bad request' } }, status);
  });
}

describe('POST /api/explain is open to everyone, within their credits', () => {
  let h: Harness;

  beforeEach(async () => {
    h = await createHarness({ GUEST_DAILY_LIMIT: '2' });
    await request(h.app).put('/api/providers/gemini').set(AUTH).send({ apiKey: GEMINI_KEY });
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    await h.close();
  });

  it('lets a normal account explain with the admin AI key, up to its daily limit', async () => {
    const fetchMock = mockGemini();
    const { token } = await createUserAccount(h.app, { dailyLimit: 1 });

    const first = await request(h.app).post('/api/explain').set(as(token)).send({ text: 'Request Management System' });
    expect(first.status).toBe(200);
    expect(first.body.result).toBe('A simple explanation.');

    const second = await request(h.app).post('/api/explain').set(as(token)).send({ text: 'Another text' });
    expect(second.status).toBe(429);
    expect(second.body.error.code).toBe('CREDIT_LIMIT_REACHED');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('counts Explain and Reply against the same free prompts of a visitor', async () => {
    const fetchMock = mockGemini();
    expect((await request(h.app).post('/api/explain').set(GUEST).send({ text: 'one' })).status).toBe(200);
    expect((await request(h.app).post('/api/write').set(GUEST).send({ prompt: 'two' })).status).toBe(200);

    const third = await request(h.app).post('/api/explain').set(GUEST).send({ text: 'three' });
    expect(third.status).toBe(429);
    expect(third.body.error.details).toMatchObject({ guest: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('gives the credit back when the explanation fails', async () => {
    mockGemini(400);
    const { token } = await createUserAccount(h.app, { dailyLimit: 1 });
    expect((await request(h.app).post('/api/explain').set(as(token)).send({ text: 'hello' })).status).toBe(502);
    expect((await request(h.app).get('/api/me').set(as(token))).body.credits).toMatchObject({ used: 0 });
  });

  it('still refuses a caller with neither an account nor an install id', async () => {
    expect((await request(h.app).post('/api/explain').send({ text: 'hello' })).status).toBe(401);
  });
});
