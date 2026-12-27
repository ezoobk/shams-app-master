import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuthMe } from '../src/api/client';

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const limited = () => reply(429, { success: false, error: 'too many' });
const signedIn = () => reply(200, { success: true, data: { user: { id: 'u1', username: 'a' }, tenantSlug: 'x' } });

describe('a request refused for too many requests (429)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** The answer, or 'hung' when a minute passes without one. */
  const settle = async (request: ReturnType<typeof getAuthMe>) => {
    let answer: Awaited<typeof request> | 'hung' = 'hung';
    void request.then((r) => (answer = r));
    await vi.advanceTimersByTimeAsync(60_000);
    return answer as Awaited<typeof request> | 'hung';
  };

  it('is tried again and answers', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(limited()).mockResolvedValueOnce(signedIn());
    vi.stubGlobal('fetch', fetchMock);
    expect(await settle(getAuthMe())).toMatchObject({ success: true, data: { user: { id: 'u1' } } });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('gives up after three attempts and says why, so the session is not taken as expired', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => limited());
    vi.stubGlobal('fetch', fetchMock);
    expect(await settle(getAuthMe())).toMatchObject({ success: false, status: 429 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('is shared by the callers that asked at the same time, and forgotten afterwards', async () => {
    const fetchMock = vi.fn().mockImplementationOnce(async () => limited()).mockImplementation(async () => signedIn());
    vi.stubGlobal('fetch', fetchMock);
    const [a, b] = await Promise.all([settle(getAuthMe()), settle(getAuthMe())]);
    expect([a, b]).toMatchObject([{ success: true }, { success: true }]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await settle(getAuthMe())).toMatchObject({ success: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
