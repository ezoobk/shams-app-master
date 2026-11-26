export const VALID_PNG_BYTES = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c63601805000000ffff03000006000557bfabd40000000049454e44ae426082',
  'hex'
);

export interface HttpJsonResult {
  status: number;
  body: Record<string, unknown>;
}

export async function httpJson(
  baseUrl: string,
  reqPath: string,
  init: RequestInit = {},
  token?: string
): Promise<HttpJsonResult> {
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(`${baseUrl}${reqPath}`, { ...init, headers });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, body };
}

export async function uploadReceiptPng(
  baseUrl: string,
  endpoint: string,
  token: string
): Promise<HttpJsonResult> {
  const res = await fetch(`${baseUrl}${endpoint}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/png' },
    body: VALID_PNG_BYTES,
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, body };
}
