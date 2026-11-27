import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { isValidUuid } from '../db/tenantContext';
import type { AuthenticatedUserPayload } from '../types/express';

interface SseTicketEntry {
  tenantId: string;
  userId: string;
  username: string;
  role: string;
  expiresAt: number;
}

const SSE_TICKET_TTL_MS = 30000;
const MAX_ACTIVE_TICKETS = 5000;
const sseTickets = new Map<string, SseTicketEntry>();
const clientsByTenant = new Map<string, Set<Response>>();

function pruneExpiredTickets(now = Date.now()): void {
  for (const [token, entry] of sseTickets.entries()) {
    if (entry.expiresAt <= now) {
      sseTickets.delete(token);
    }
  }
}

const ssePing = setInterval(() => {
  pruneExpiredTickets();
  for (const [tenantId, tenantClients] of clientsByTenant.entries()) {
    for (const client of tenantClients) {
      try {
        client.write(': ping\n\n');
      } catch {
        tenantClients.delete(client);
      }
    }
    if (tenantClients.size === 0) {
      clientsByTenant.delete(tenantId);
    }
  }
}, 25000);
ssePing.unref();

/**
 * Issues a single-use, short-lived (30s) SSE connection ticket bound strictly to the user's `tenantId`.
 */
export function issueEventTicket(user: AuthenticatedUserPayload): { ticket: string; expiresInMs: number } | null {
  if (!isValidUuid(user.tenantId)) return null;
  const now = Date.now();
  if (sseTickets.size >= MAX_ACTIVE_TICKETS) {
    pruneExpiredTickets(now);
  }
  const ticket = crypto.randomBytes(32).toString('hex');
  sseTickets.set(ticket, {
    tenantId: user.tenantId.trim().toLowerCase(),
    userId: user.id,
    username: user.username,
    role: user.role,
    expiresAt: now + SSE_TICKET_TTL_MS,
  });
  return { ticket, expiresInMs: SSE_TICKET_TTL_MS };
}

/**
 * Consumes a single-use SSE ticket immediately (`delete` on first read) and returns its bound identity.
 */
export function consumeEventTicket(ticket: string): AuthenticatedUserPayload | null {
  const clean = ticket.trim();
  if (!clean) return null;
  const entry = sseTickets.get(clean);
  if (!entry) return null;
  sseTickets.delete(clean);
  if (entry.expiresAt <= Date.now()) return null;

  return {
    id: entry.userId,
    username: entry.username,
    role: entry.role,
    tenantId: entry.tenantId,
  };
}

/**
 * Broadcasts an arbitrary tenant-isolated JSON SSE payload (`DB_CHANGE`, `job:updated`, etc.).
 */
export function notifyTenantEvent(
  tenantId: string | null | undefined,
  payload: Record<string, unknown>
): void {
  if (!isValidUuid(tenantId)) return;
  const key = tenantId.trim().toLowerCase();
  const tenantClients = clientsByTenant.get(key);
  if (!tenantClients || tenantClients.size === 0) return;

  const frame = `data: ${JSON.stringify(payload)}\n\n`;
  for (const client of tenantClients) {
    try {
      client.write(frame);
    } catch {
      tenantClients.delete(client);
    }
  }
  if (tenantClients.size === 0) {
    clientsByTenant.delete(key);
  }
}

/**
 * Broadcasts a collection change notification strictly to SSE subscribers of the matching tenantId.
 */
export function notifyTenantClients(tenantId: string | null | undefined, table: string): void {
  notifyTenantEvent(tenantId, { type: 'DB_CHANGE', table });
}

/**
 * Schedules a post-commit SSE broadcast once the HTTP response completes without holding any DB connection.
 */
export function scheduleTenantChangeBroadcast(
  res: Response,
  tenantId: string | null | undefined,
  table: string
): void {
  if (!isValidUuid(tenantId)) return;
  const normalizedTenant = tenantId.trim().toLowerCase();
  res.once('finish', () => {
    if (res.statusCode >= 200 && res.statusCode < 400) {
      notifyTenantClients(normalizedTenant, table);
    }
  });
}

/**
 * Clears timers, active SSE tickets, and open streams during graceful shutdown.
 */
export function closeSseHub(): void {
  clearInterval(ssePing);
  sseTickets.clear();
  for (const tenantClients of clientsByTenant.values()) {
    for (const client of tenantClients) {
      try {
        client.end();
      } catch {
        // Ignore already-closed client sockets
      }
    }
  }
  clientsByTenant.clear();
}

/**
 * Creates the tenant-isolated SSE router (`POST /api/events/ticket`, `GET /api/events`) without reserving any DB Pool connection.
 */
export function createEventsRouter(): Router {
  const router = Router();

  router.post('/ticket', (req: Request, res: Response) => {
    if (!req.user || !isValidUuid(req.user.tenantId)) {
      res.status(401).json({
        success: false,
        error: 'رمز التوثيق وصلاحية المستأجر مطلوبان لإصدار تذكرة البث (401 Unauthorized)',
      });
      return;
    }
    const issued = issueEventTicket(req.user);
    if (!issued) {
      res.status(403).json({ success: false, error: 'تعذر إصدار تذكرة البث للمستأجر' });
      return;
    }
    res.json({ success: true, data: issued });
  });

  router.get('/', (req: Request, res: Response) => {
    const rawTenantId = req.user?.tenantId;
    if (!isValidUuid(rawTenantId)) {
      res.status(401).json({
        success: false,
        error: 'معرّف المستأجر مطلوب لفتح قناة المزامنة اللحظية (401 Unauthorized)',
      });
      return;
    }

    const tenantKey = rawTenantId.trim().toLowerCase();
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    res.write(`data: ${JSON.stringify({ type: 'CONNECTED' })}\n\n`);

    let tenantSet = clientsByTenant.get(tenantKey);
    if (!tenantSet) {
      tenantSet = new Set<Response>();
      clientsByTenant.set(tenantKey, tenantSet);
    }
    tenantSet.add(res);

    req.on('close', () => {
      const current = clientsByTenant.get(tenantKey);
      if (current) {
        current.delete(res);
        if (current.size === 0) {
          clientsByTenant.delete(tenantKey);
        }
      }
    });
  });

  return router;
}
