import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildAuthRateLimiter } from '../server/middleware/security';
import { signAuthToken, signChallengeToken } from '../server/middleware/auth';

const user = { id: 'u1', username: 'a', displayName: 'أ', role: 'user', tenantId: '11111111-1111-4111-8111-111111111111' };

describe('login attempts limit per address', () => {
  let server: Server;
  let base = '';

  beforeEach(async () => {
    const app = express();
    app.use('/api/auth/', buildAuthRateLimiter());
    app.use((_req, res) => void res.json({ success: true }));
    await new Promise<void>((resolve) => (server = app.listen(0, '127.0.0.1', resolve)));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterEach(() => new Promise((resolve) => server.close(resolve)));

  const statuses = async (times: number, path: string, token?: string, method = 'GET') => {
    const out: number[] = [];
    for (let i = 0; i < times; i++) {
      const res = await fetch(base + path, { method, headers: token ? { Authorization: `Bearer ${token}` } : {} });
      out.push(res.status);
    }
    return out;
  };
  const refused = (list: number[]) => list.filter((s) => s === 429).length;

  it('lets an office on one address open the app: own-account requests do not use up the login attempts', async () => {
    const token = signAuthToken(user);
    for (const path of ['/api/auth/me', '/api/auth/me/nav-preferences', '/api/auth/me/guide-state?x=1']) {
      expect(refused(await statuses(20, path, token))).toBe(0);
    }
    expect(refused(await statuses(20, '/api/auth/me/guide-state', token, 'PUT'))).toBe(0);
    expect(refused(await statuses(15, '/api/auth/login', undefined, 'POST'))).toBe(0);
  });

  it('still stops login attempts after 15, with or without a session', async () => {
    expect(refused(await statuses(16, '/api/auth/login', signAuthToken(user), 'POST'))).toBe(1);
  });

  it('still limits own-account requests without a valid session', async () => {
    const tokens = [undefined, 'not-a-token', signChallengeToken(user)];
    const all: number[] = [];
    for (const token of tokens) all.push(...(await statuses(6, '/api/auth/me', token)));
    expect(refused(all)).toBe(3);
  });

  it('still limits the two-step and password reset routes for a signed-in user', async () => {
    const token = signAuthToken(user);
    expect(refused(await statuses(16, '/api/auth/2fa/disable', token, 'POST'))).toBe(1);
  });
});
