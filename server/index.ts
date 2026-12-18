import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, getPool } from './db/pool';
import { getDefaultAppLogger } from './middleware/requestLogger';
import { closeSseHub } from './routes/eventsRoutes';
import { closeReportQueue } from './services/queue/reportQueue';
import { ensureSessionRevocationSync, stopSessionRevocationSync } from './services/sessionRevocation';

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
  // Behind a tunnel or proxy on the same machine, SERVER_HOST=127.0.0.1 keeps the API off the local network.
  const host = process.env.SERVER_HOST?.trim() || '0.0.0.0';
  ensureSessionRevocationSync();
  const server = app.listen(port, host, () => {
    logger.info(
      { port, host, serveStatic, engine: 'postgresql17-force-rls' },
      'shams_api_listening'
    );
  });
  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      logger.fatal(
        { port },
        `shams_api_port_in_use: port ${port} is already used by another process (for example an older dev backend started by Vite). Stop it or set SERVER_PORT.`
      );
      console.error(`\n[API] المنفذ ${port} مستخدم من عملية أخرى. أوقفها ثم أعد التشغيل، أو استخدم SERVER_PORT مختلفاً.\n`);
    } else {
      logger.fatal({ err_msg: err.message }, 'shams_api_listen_failed');
    }
    void closePool().finally(() => process.exit(1));
  });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'shams_api_shutdown_initiated');
    closeSseHub();
    stopSessionRevocationSync();
    server.close(async () => {
      try {
        await closeReportQueue().catch(() => undefined);
        await closePool();
      } finally {
        process.exit(0);
      }
    });
  };

  // Started by `npm run dev`: exit with Vite even if Vite was killed without running its cleanup.
  const parentPid = Number(process.env.SHAMS_PARENT_PID);
  if (Number.isInteger(parentPid) && parentPid > 0) {
    setInterval(() => {
      try {
        process.kill(parentPid, 0);
      } catch {
        void shutdown('PARENT_EXITED');
      }
    }, 3000).unref();
  }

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
