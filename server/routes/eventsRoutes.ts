import { Router, type Request, type Response } from 'express';
import { isValidUuid } from '../db/tenantContext';

const clientsByTenant = new Map<string, Set<Response>>();

const ssePing = setInterval(() => {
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
 * Broadcasts a collection change notification strictly to SSE subscribers of the matching tenantId.
 */
export function notifyTenantClients(tenantId: string | null | undefined, table: string): void {
  if (!isValidUuid(tenantId)) return;
  const key = tenantId.trim().toLowerCase();
  const tenantClients = clientsByTenant.get(key);
  if (!tenantClients || tenantClients.size === 0) return;

  const frame = `data: ${JSON.stringify({ type: 'DB_CHANGE', table })}\n\n`;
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
 * Clears the SSE heartbeat timer and closes active streams during graceful shutdown.
 */
export function closeSseHub(): void {
  clearInterval(ssePing);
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
 * Creates the tenant-isolated SSE router without reserving any PostgreSQL Pool connection.
 */
export function createEventsRouter(): Router {
  const router = Router();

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
