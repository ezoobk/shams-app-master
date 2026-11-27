import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, getPool } from './db/pool';
import { closeSseHub } from './routes/eventsRoutes';

async function startStandaloneServer(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());

  const portRaw = process.env.SERVER_PORT || process.env.PORT || '3112';
  const port = Number.parseInt(portRaw, 10) || 3112;

  // Verify PostgreSQL connectivity eagerly before binding port
  const pool = getPool();
  await pool.query('SELECT 1');

  const serveStatic = process.env.SERVE_STATIC !== 'false';
  const app = createServerApp({ serveStatic });
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`[PG Server] Listening on http://0.0.0.0:${port}`);
    console.log(`[PG Server] Backend Engine: PostgreSQL 17 + Strict Fail-Closed RLS (shams_app)`);
  });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[PG Server] Received ${signal}, shutting down gracefully...`);
    closeSseHub();
    server.close(async () => {
      try {
        await closePool();
      } finally {
        process.exit(0);
      }
    });
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

void startStandaloneServer().catch(async (err: unknown) => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`[PG Server] Fatal startup error: ${msg}`);
  await closePool().catch(() => undefined);
  process.exit(1);
});
