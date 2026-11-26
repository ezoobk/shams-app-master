import path from 'node:path';
import { loadAgentConfig, loadAgentEnvFile } from './config.js';
import { OfflineAttendanceBuffer } from './offlineBuffer.js';
import { TcpZkAttendanceSource } from './zkTcpClient.js';
import { AgentRunner } from './agentRunner.js';

function bootstrap(): void {
  loadAgentEnvFile(path.resolve(process.cwd(), '.env'));
  const config = loadAgentConfig();
  const buffer = new OfflineAttendanceBuffer(config.bufferDbPath);
  const zkSource = new TcpZkAttendanceSource();
  const runner = new AgentRunner({ config, zkSource, buffer });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Shams Agent] Received ${signal}, shutting down cleanly...`);
    try {
      await runner.stop();
      process.exit(0);
    } catch (err) {
      console.error('[Shams Agent] Shutdown error:', err);
      process.exit(1);
    }
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  runner.start();
}

bootstrap();
