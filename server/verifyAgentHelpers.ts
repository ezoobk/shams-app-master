import assert from 'node:assert/strict';
import { httpJson } from './verifyBillingHelpers';

/** Links an agent the way the setup page does: a code from the admin, exchanged for a key. */
export async function linkAgentForVerify(
  baseUrl: string,
  adminToken: string,
  hostName = 'FACTORY-PC'
): Promise<{ agentId: string; tenantId: string; tenantName: string; apiKey: string }> {
  const issued = await httpJson(baseUrl, '/api/zkteco/pairing-code', { method: 'POST' }, adminToken);
  assert.equal(issued.status, 201);
  const { code } = issued.body.data as { code: string };
  const claimed = await httpJson(baseUrl, '/api/public/agent-pairing/claim', {
    method: 'POST',
    body: JSON.stringify({ code, hostName, networks: ['192.168.16.20/24'], agentVersion: 'verify' }),
  });
  assert.equal(claimed.status, 200, JSON.stringify(claimed.body));
  return claimed.body.data as { agentId: string; tenantId: string; tenantName: string; apiKey: string };
}
