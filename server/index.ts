import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, getPool } from './db/pool';
import { getDefaultAppLogger } from './middleware/requestLogger';
import { closeSseHub } from './routes/eventsRoutes';
import { closeReportQueue } from './services/queue/reportQueue';

async function startStandaloneServer(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());
  const logger = getDefaultAppLogger();

  const portRaw = process.env.SERVER_PORT || process.env.PORT || '3112';
  const port = Number.parseInt(portRaw, 10) || 3112;

  // Verify PostgreSQL connectivity eagerly before binding port
  const pool = getPool();
  await pool.query('SELECT 1');

  const serveStatic = process.env.SERVE_STATIC !== 'false';
  const app = createServerApp({ serveStatic });
  const server = app.listen(port, '0.0.0.0', () => {
    logger.info(
      { port, serveStatic, engine: 'postgresql17-force-rls' },
      'shams_api_listening'
    );
  });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'shams_api_shutdown_initiated');
    closeSseHub();
    server.close(async () => {
      try {
        await closeReportQueue().catch(() => undefined);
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
  getDefaultAppLogger().fatal({ err_msg: msg }, 'shams_api_fatal_startup');
  await closePool().catch(() => undefined);
  process.exit(1);
});
