import fs from 'node:fs';
import http from 'node:http';
import net, { type AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { bufferPathFor, normalizeSiteUrl, startSetupServer } from '../agent/src/setupServer';
import { buildTaskXml } from '../agent/src/windowsTask';
import { makeCommKey, parseZkAttendance } from '../agent/src/zkProtocol';
import { startZkSimulator, type SimOptions, type SimPunch } from '../agent/src/zkSimulator';
import { isLocalNetworkIp, TcpZkAttendanceSource } from '../agent/src/zkTcpClient';

const cleanups: Array<() => unknown> = [];
afterEach(async () => {
  for (const fn of cleanups.splice(0).reverse()) await fn();
});

const source = new TcpZkAttendanceSource(true);
const sim = async (options: Partial<SimOptions> & { punches: SimPunch[] }) => {
  const device = await startZkSimulator({ serial: 'SIM-1', ...options });
  cleanups.push(device.close);
  return { device, target: { ip: '127.0.0.1', port: device.port, commKey: '', timeoutMs: 1500 } };
};

const punches: SimPunch[] = [
  { user: '105', time: '2026-12-23 08:58:10' },
  { user: '7', time: '2026-12-23 09:01:44' },
  { user: '105', time: '2026-12-23 18:05:59', state: 1 },
];
const many: SimPunch[] = Array.from({ length: 5000 }, (_, i) => ({
  user: String(100 + (i % 30)),
  time: `2026-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')} 09:${String(i % 60).padStart(2, '0')}:00`,
}));

describe('reading a ZKTeco device', () => {
  for (const recordSize of [40, 16, 8] as const) {
    for (const plainOnly of [false, true]) {
      it(`reads ${recordSize}-byte records${plainOnly ? ' without the read buffer' : ''}`, async () => {
        const { target } = await sim({ punches, recordSize, plainOnly });
        const res = await source.fetchAttendanceLogs(target);
        expect(res).toMatchObject({ serialNumber: 'SIM-1', model: 'F18/ID', logCount: 3 });
        expect(res.logs.map((l) => [l.deviceUserId, l.checkTime, l.checkType])).toEqual([
          ['105', '2026-12-23 08:58:10', 'I'],
          ['7', '2026-12-23 09:01:44', 'I'],
          ['105', '2026-12-23 18:05:59', 'O'],
        ]);
      });
    }
  }

  it('reads a long log in pieces over a slow network', async () => {
    const { target } = await sim({ punches: many, fragment: true });
    const { logs } = await source.fetchAttendanceLogs(target);
    expect(logs.map((l) => [l.deviceUserId, l.checkTime])).toEqual(many.map((p) => [p.user, p.time]));
  });

  it('reads an empty device', async () => {
    const { target } = await sim({ punches: [] });
    expect((await source.fetchAttendanceLogs(target)).logs).toEqual([]);
  });

  it('scrambles the communication password as the device expects', () => {
    expect(makeCommKey(0, 4242).toString('hex')).toBe('617d3269');
    expect(makeCommKey(123456, 4242).toString('hex')).toBe('267f32e9');
    expect(makeCommKey(999999, 65000).toString('hex')).toBe('22813294');
  });

  it('asks for the communication password, refuses a wrong one, and works with the right one', async () => {
    const { target } = await sim({ punches, commKey: '123456' });
    await expect(source.probe(target)).rejects.toMatchObject({ code: 'COMM_KEY_REQUIRED' });
    await expect(source.probe({ ...target, commKey: '111' })).rejects.toMatchObject({ code: 'COMM_KEY_WRONG' });
    expect((await source.fetchAttendanceLogs({ ...target, commKey: '123456' })).logs).toHaveLength(3);
  });

  it('says what is wrong instead of returning no punches', async () => {
    const { device, target } = await sim({ punches });
    await device.close();
    await expect(source.probe(target)).rejects.toMatchObject({ code: 'REFUSED' });

    const listen = async (onSocket: (s: net.Socket) => void): Promise<number> => {
      const open = new Set<net.Socket>();
      const server = net.createServer((s) => {
        open.add(s);
        s.on('error', () => undefined);
        onSocket(s);
      });
      await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
      cleanups.push(() => {
        for (const s of open) s.destroy();
        server.close();
      });
      return (server.address() as AddressInfo).port;
    };
    const silent = await listen(() => undefined);
    await expect(source.probe({ ...target, port: silent, timeoutMs: 300 })).rejects.toMatchObject({ code: 'TIMEOUT' });
    const web = await listen((s) => s.on('data', () => s.write('HTTP/1.1 400 Bad Request\r\n\r\n')));
    await expect(source.probe({ ...target, port: web })).rejects.toMatchObject({ code: 'NOT_ZK' });

    const odd = Buffer.alloc(4 + 57);
    odd.writeUInt32LE(57, 0);
    expect(() => parseZkAttendance(odd, 3, 'x')).toThrow(/غير معروفة/);
  });

  it('connects only inside a local network', async () => {
    for (const ip of ['192.168.16.200', '10.0.0.4', '172.16.0.9', '172.31.255.1']) expect(isLocalNetworkIp(ip)).toBe(true);
    for (const ip of ['8.8.8.8', '172.32.0.1', '169.254.169.254', '127.0.0.1', '0.0.0.0', 'site.ly']) {
      expect(isLocalNetworkIp(ip)).toBe(false);
    }
    await expect(
      new TcpZkAttendanceSource().probe({ ip: '8.8.8.8', port: 4370, commKey: '', timeoutMs: 300 }),
    ).rejects.toMatchObject({ code: 'BAD_ADDRESS' });
  });
});

describe('the setup page', () => {
  const open = async (claimReply: { status: number; body: unknown }) => {
    const claims: unknown[] = [];
    const site = http.createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        claims.push(JSON.parse(raw));
        res.writeHead(claimReply.status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(claimReply.body));
      });
    });
    await new Promise<void>((r) => site.listen(0, '127.0.0.1', r));
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'duha-setup-'));
    const steps: string[] = [];
    const setup = await startSetupServer({
      dataDir,
      defaultSiteUrl: `http://127.0.0.1:${(site.address() as AddressInfo).port}`,
      actions: {
        prepare: async () => (steps.push('prepare'), 'C:\\agent.exe'),
        activate: (exe) => steps.push(`activate ${exe}`),
        remove: () => steps.push('remove'),
      },
    });
    cleanups.push(() => site.close(), () => fs.rmSync(dataDir, { recursive: true, force: true }), setup.close);
    return { setup, dataDir, steps, claims };
  };
  const claimed = { agentId: 'a', tenantId: 't-1', tenantName: 'ورشة <النور>', apiKey: 'shms_ag_secret' };

  it('links with a code, then shows the company', async () => {
    const { setup, dataDir, steps, claims } = await open({ status: 200, body: { success: true, data: claimed } });
    const res = await fetch(`${setup.url}link`, { method: 'POST', body: JSON.stringify({ code: 'abcd-2345' }) });
    expect(await res.json()).toEqual({ tenantName: claimed.tenantName });
    expect(steps).toEqual(['prepare', 'activate C:\\agent.exe']);
    expect(claims[0]).toMatchObject({ code: 'abcd-2345', hostName: os.hostname() });
    expect(JSON.parse(fs.readFileSync(path.join(dataDir, 'agent.json'), 'utf8')).apiKey).toBe('shms_ag_secret');
    const page = await (await fetch(setup.url)).text();
    expect(page).toContain('ورشة &lt;النور&gt;');
    expect(page).not.toContain('shms_ag_secret');
  });

  it('shows the site’s answer and changes nothing when the code is refused', async () => {
    const { setup, dataDir, steps } = await open({ status: 400, body: { success: false, error: 'رمز الربط غير صحيح' } });
    const res = await fetch(`${setup.url}link`, { method: 'POST', body: JSON.stringify({ code: 'x' }) });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'رمز الربط غير صحيح' });
    expect(steps).toEqual(['prepare']);
    expect(fs.existsSync(path.join(dataDir, 'agent.json'))).toBe(false);
  });

  it('answers only the address it was opened with', async () => {
    const { setup, steps } = await open({ status: 200, body: { data: claimed } });
    const { origin } = new URL(setup.url);
    expect((await fetch(`${origin}/`)).status).toBe(404);
    expect((await fetch(`${origin}/wrong/link`, { method: 'POST', body: '{}' })).status).toBe(404);
    const status = await new Promise<number | undefined>((resolve) => {
      http.get(setup.url, { headers: { Host: 'evil.example' } }, (r) => resolve(r.statusCode));
    });
    expect(status).toBe(404);
    expect(steps).toEqual([]);
  });

  it('takes a safe site address only', () => {
    expect(normalizeSiteUrl('duha.shams.com.ly/hr')).toBe('https://duha.shams.com.ly');
    expect(() => normalizeSiteUrl('http://duha.shams.com.ly')).toThrow();
    expect(bufferPathFor('d', '../x')).not.toContain('..');
  });

  it('starts with Windows before sign-in, as the restricted service account', () => {
    const xml = buildTaskXml('C:\\Program Files\\A & B\\DuhaAgent.exe');
    expect(xml).toContain('<BootTrigger>');
    expect(xml).toContain('<UserId>S-1-5-19</UserId>');
    expect(xml).toContain('A &amp; B');
  });
});
