import path from 'node:path';
import { loadAgentConfig, loadAgentEnvFile } from './config.js';
import { OfflineAttendanceBuffer } from './offlineBuffer.js';
import { TcpZkAttendanceSource } from './zkTcpClient.js';
import { AgentRunner } from './agentRunner.js';
import {
  LocalPrintBridgeServer,
  MockPrintBridgeTransport,
  OsSpoolerPrintBridgeTransport,
  RawTcpPrintBridgeTransport,
} from './printBridge.js';

async function bootstrap(): Promise<void> {
  loadAgentEnvFile(path.resolve(process.cwd(), '.env'));
  const config = loadAgentConfig();
  const buffer = new OfflineAttendanceBuffer(config.bufferDbPath);
  const zkSource = new TcpZkAttendanceSource();
  const runner = new AgentRunner({ config, zkSource, buffer });

  let printBridge: LocalPrintBridgeServer | null = null;
  if (config.printBridge.enabled) {
    const transport =
      config.printBridge.transportMode === 'mock'
        ? new MockPrintBridgeTransport()
        : config.printBridge.transportMode === 'raw_tcp'
          ? new RawTcpPrintBridgeTransport(
              config.printBridge.rawTcpHost,
              config.printBridge.rawTcpPort
            )
          : new OsSpoolerPrintBridgeTransport();

    printBridge = new LocalPrintBridgeServer(config.printBridge, transport);
    await printBridge.start();
  }

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Shams Agent] Received ${signal}, shutting down cleanly...`);
    try {
      if (printBridge) {
        await printBridge.stop();
      }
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

bootstrap().catch((err) => {
  console.error('[Shams Agent] Fatal startup error:', err);
  process.exit(1);
});
