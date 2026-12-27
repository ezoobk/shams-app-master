import fs from 'node:fs';
import path from 'node:path';
import { AgentRunner } from './agentRunner.js';
import type { AgentLogger } from './cloudUploader.js';
import { defaultDataDir, loadAgentConfig, loadAgentEnvFile, readLinkFile } from './config.js';
import { createFileLogger } from './logFile.js';
import { OfflineAttendanceBuffer } from './offlineBuffer.js';
import {
  LocalPrintBridgeServer,
  MockPrintBridgeTransport,
  OsSpoolerPrintBridgeTransport,
  RawTcpPrintBridgeTransport,
} from './printBridge.js';
import { bufferPathFor, startSetupServer } from './setupServer.js';
import {
  copyProgram,
  isElevated,
  lockDataDir,
  openInBrowser,
  registerAndStartTask,
  relaunchElevated,
  removeTask,
  stopTask,
} from './windowsTask.js';
import { TcpZkAttendanceSource } from './zkTcpClient.js';

/** Replaced with the site's address when the installer is built. */
declare const __DUHA_SITE_URL__: string | undefined;
const DEFAULT_SITE_URL =
  typeof __DUHA_SITE_URL__ === 'string' ? __DUHA_SITE_URL__ : process.env.CLOUD_API_URL || 'http://127.0.0.1:3112';

async function runAgent(logger: AgentLogger): Promise<void> {
  const dataDir = defaultDataDir();
  fs.mkdirSync(dataDir, { recursive: true });
  loadAgentEnvFile(path.join(dataDir, '.env'));

  const link = readLinkFile(dataDir);
  if (!link) throw new Error(`This PC is not linked: ${dataDir} has no agent.json. Open the installer to link it.`);
  const config = loadAgentConfig({
    cloudApiUrl: link.cloudApiUrl,
    agentApiKey: link.apiKey,
    bufferDbPath: bufferPathFor(dataDir, link.tenantId),
  });
  const runner = new AgentRunner({
    config,
    zkSource: new TcpZkAttendanceSource(process.env.DUHA_AGENT_ALLOW_LOOPBACK === '1'),
    buffer: new OfflineAttendanceBuffer(config.bufferDbPath),
    logger,
  });

  let printBridge: LocalPrintBridgeServer | null = null;
  if (config.printBridge.enabled) {
    const { transportMode, rawTcpHost, rawTcpPort } = config.printBridge;
    const transport =
      transportMode === 'mock'
        ? new MockPrintBridgeTransport()
        : transportMode === 'raw_tcp'
          ? new RawTcpPrintBridgeTransport(rawTcpHost, rawTcpPort)
          : new OsSpoolerPrintBridgeTransport();
    printBridge = new LocalPrintBridgeServer(config.printBridge, transport);
    await printBridge.start();
  }

  let shuttingDown = false;
  const shutdown = async (): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    await printBridge?.stop();
    await runner.stop();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
  runner.start();
}

async function runSetup(): Promise<void> {
  if (!isElevated()) {
    relaunchElevated();
    return;
  }
  const dataDir = defaultDataDir();
  const setup = await startSetupServer({
    dataDir,
    defaultSiteUrl: DEFAULT_SITE_URL,
    actions: {
      prepare: async () => {
        stopTask();
        // Locked before the key is written into it.
        fs.mkdirSync(dataDir, { recursive: true });
        lockDataDir(dataDir);
        return copyProgram();
      },
      activate: registerAndStartTask,
      remove: removeTask,
    },
    onIdle: () => process.exit(0),
  });
  openInBrowser(setup.url);
}

const running = process.argv.includes('--run');
const logger: AgentLogger = running ? createFileLogger(defaultDataDir()) : console;
(running ? runAgent(logger) : runSetup()).catch((err: unknown) => {
  logger.error(`[Duha Agent] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
