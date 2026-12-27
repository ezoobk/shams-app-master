import fs from 'node:fs';
import path from 'node:path';
import type { AgentLogger } from './cloudUploader.js';

const MAX_LOG_BYTES = 2 * 1024 * 1024;

/** The agent runs without a window, so its messages go to a small file that starts over when it fills. */
export function createFileLogger(dataDir: string): AgentLogger {
  const file = path.join(dataDir, 'agent.log');
  const write = (level: string, message: string): void => {
    try {
      if (fs.existsSync(file) && fs.statSync(file).size > MAX_LOG_BYTES) fs.renameSync(file, `${file}.old`);
      fs.appendFileSync(file, `${new Date().toISOString()} ${level} ${message}\n`, 'utf8');
    } catch {
      // A full disk must not stop the agent.
    }
  };
  return {
    info: (message) => write('INFO', message),
    warn: (message) => write('WARN', message),
    error: (message) => write('ERROR', message),
  };
}
