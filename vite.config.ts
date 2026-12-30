import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { spawn, spawnSync, type ChildProcess } from 'child_process';
import net from 'net';

// SERVER_PORT comes from this folder's .env: a second working copy has its own API beside the first one's.
const API_PORT = Number(process.env.DEV_API_PORT || loadEnv('development', process.cwd(), 'SERVER_').SERVER_PORT) || 3112;

function isPortInUse(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: '127.0.0.1' });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
  });
}

/**
 * Starts the PostgreSQL API (`npm run server:start`) next to `npm run dev` when nothing is listening on
 * its port yet (SERVER_PORT in .env, else 3112), and stops it with Vite. If the API is already running (started separately), it is reused.
 * Set DEV_SKIP_API=1 to never start it from Vite.
 */
function devBackendPlugin(): Plugin {
  let child: ChildProcess | null = null;
  const stopChild = () => {
    const running = child;
    child = null;
    if (!running || running.exitCode !== null || !running.pid) return;
    if (process.platform === 'win32') {
      // shell: true wraps npm in cmd.exe; kill the whole tree so the API does not outlive Vite.
      spawnSync('taskkill', ['/PID', String(running.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      running.kill();
    }
  };

  return {
    name: 'dev-backend-server',
    apply: 'serve', // Only runs during `npm run dev`
    async configureServer(server) {
      if (process.env.DEV_SKIP_API === '1') return;
      if (await isPortInUse(API_PORT)) {
        console.log(`[Dev API] Port ${API_PORT} is already in use; using the API that is already running.`);
        return;
      }
      console.log(`[Dev API] Starting the PostgreSQL API on port ${API_PORT} (npm run server:start)…`);
      child = spawn('npm', ['run', 'server:start'], {
        cwd: process.cwd(),
        env: { ...process.env, SERVER_PORT: String(API_PORT), SHAMS_PARENT_PID: String(process.pid) },
        stdio: 'inherit',
        shell: process.platform === 'win32',
      });
      const started = child;
      started.on('exit', (code, signal) => {
        if (child === started) {
          console.error(`[Dev API] The API process exited (code ${code ?? 'null'}, signal ${signal ?? 'none'}).`);
          child = null;
        }
      });
      server.httpServer?.once('close', stopChild);
      process.once('exit', stopChild);
      for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
        process.once(sig, () => {
          stopChild();
          process.exit(0);
        });
      }    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), devBackendPlugin()],
  server: {
    watch: {
      // Visual Studio keeps its index files in .vs/ locked; watching them crashes Vite with EBUSY.
      ignored: ['**/.vs/**', '**/.claude/**', '**/server/**', '**/electron/**', '**/*.log'],
    },
    proxy: {
      '/api': {
        target: `http://localhost:${API_PORT}`,
        changeOrigin: true,
      },
    },
  },
});
