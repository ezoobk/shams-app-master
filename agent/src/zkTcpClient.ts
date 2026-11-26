import net from 'node:net';
import {
  ZK_CMD,
  ZK_USHORT_MAX,
  encodeTcpZkPacket,
  parseZkAttendancePayload,
  tryDecodeTcpZkFrame,
  type ZkPacket,
  type ZkPunchRecord,
} from './zkProtocol.js';

export type { ZkPunchRecord };

export interface ZkFetchResult {
  serialNumber: string;
  deviceIp: string;
  devicePort: number;
  logs: ZkPunchRecord[];
  elapsedMs: number;
}

export interface ZkAttendanceSource {
  fetchAttendanceLogs(ip: string, port: number, timeoutMs: number): Promise<ZkFetchResult>;
}

/**
 * Validates IPv4 host string cleanly (aligned with `electron/zktecoBridge.cjs`).
 */
export function validateIPv4(ip: string): string {
  const str = ip.trim();
  const match = str.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) {
    throw new Error(`صيغة عنوان IP غير صالحة: "${ip}"`);
  }
  for (let i = 1; i <= 4; i++) {
    const octet = Number(match[i]);
    if (octet < 0 || octet > 255) {
      throw new Error(`رقم مقطع IP غير صالح: "${match[i]}"`);
    }
  }
  return str;
}

export function validateTcpPort(port: number): number {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`رقم منفذ TCP غير صالح: "${port}"`);
  }
  return port;
}

class FramedZkSocketSession {
  private socket: net.Socket;
  private rxBuffer: Buffer = Buffer.alloc(0);
  private sessionId = 0;
  private replyId = ZK_USHORT_MAX - 1;
  private pendingResolve: ((pkt: ZkPacket) => void) | null = null;
  private pendingReject: ((err: Error) => void) | null = null;
  private readonly timeoutMs: number;

  constructor(socket: net.Socket, timeoutMs: number) {
    this.socket = socket;
    this.timeoutMs = timeoutMs;

    this.socket.on('data', (chunk: Buffer) => {
      this.rxBuffer = Buffer.concat([this.rxBuffer, chunk]);
      this.drainIfReady();
    });
    this.socket.on('error', (err: Error) => {
      this.failPending(err);
    });
    this.socket.on('close', () => {
      this.failPending(new Error('أغلق جهاز البصمة اتصال TCP بشكل غير متوقع.'));
    });
  }

  private failPending(err: Error): void {
    const reject = this.pendingReject;
    this.pendingResolve = null;
    this.pendingReject = null;
    if (reject) reject(err);
  }

  private drainIfReady(): void {
    if (!this.pendingResolve) return;
    try {
      const decoded = tryDecodeTcpZkFrame(this.rxBuffer);
      if (!decoded) return;
      this.rxBuffer = decoded.rest;
      const resolve = this.pendingResolve;
      this.pendingResolve = null;
      this.pendingReject = null;
      resolve(decoded.packet);
    } catch (err) {
      this.failPending(err instanceof Error ? err : new Error(String(err)));
    }
  }

  async nextPacket(): Promise<ZkPacket> {
    const preDecoded = tryDecodeTcpZkFrame(this.rxBuffer);
    if (preDecoded) {
      this.rxBuffer = preDecoded.rest;
      return preDecoded.packet;
    }

    return new Promise<ZkPacket>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pendingReject === wrappedReject) {
          this.pendingResolve = null;
          this.pendingReject = null;
          reject(new Error(`انتهت مهلة قراءة حزمة ZKTeco (${this.timeoutMs}ms)`));
        }
      }, this.timeoutMs);

      const wrappedResolve = (pkt: ZkPacket): void => {
        clearTimeout(timer);
        resolve(pkt);
      };
      const wrappedReject = (err: Error): void => {
        clearTimeout(timer);
        reject(err);
      };

      this.pendingResolve = wrappedResolve;
      this.pendingReject = wrappedReject;
    });
  }

  async sendCommand(command: number, payload: Buffer = Buffer.alloc(0)): Promise<ZkPacket> {
    this.replyId = (this.replyId + 1) % ZK_USHORT_MAX;
    const frame = encodeTcpZkPacket(command, this.sessionId, this.replyId, payload);
    this.socket.write(frame);
    const resp = await this.nextPacket();
    if (command === ZK_CMD.CONNECT && resp.sessionId !== 0) {
      this.sessionId = resp.sessionId;
    }
    return resp;
  }

  async readLargeBuffer(command: number, payload: Buffer = Buffer.alloc(0)): Promise<Buffer> {
    const first = await this.sendCommand(command, payload);
    if (first.command === ZK_CMD.ACK_DATA) {
      return first.payload;
    }
    if (first.command !== ZK_CMD.PREPARE_DATA || first.payload.length < 4) {
      return Buffer.alloc(0);
    }

    const totalSize = first.payload.readUInt32LE(0);
    const chunks: Buffer[] = [];
    let received = 0;

    while (received < totalSize) {
      const dataPkt = await this.nextPacket();
      if (dataPkt.command === ZK_CMD.DATA) {
        chunks.push(dataPkt.payload);
        received += dataPkt.payload.length;
      } else if (dataPkt.command === ZK_CMD.ACK_OK) {
        break;
      } else {
        throw new Error(`استجابة غير متوقعة أثناء قراءة البصمات: ${dataPkt.command}`);
      }
    }

    try {
      await this.sendCommand(ZK_CMD.FREE_DATA);
    } catch {
      // Ignore post-read cleanup error
    }
    return Buffer.concat(chunks).subarray(0, totalSize);
  }
}

/**
 * Pure Node.js ZKTeco TCP/IP port 4370 attendance pull client with strict timeout & `finally` socket disposal.
 */
export class TcpZkAttendanceSource implements ZkAttendanceSource {
  async fetchAttendanceLogs(ip: string, port: number, timeoutMs: number): Promise<ZkFetchResult> {
    const safeIp = validateIPv4(ip);
    const safePort = validateTcpPort(port);
    const started = Date.now();
    const socket = new net.Socket();
    let connectTimer: ReturnType<typeof setTimeout> | null = null;

    try {
      await new Promise<void>((resolve, reject) => {
        connectTimer = setTimeout(() => {
          reject(new Error(`تعذر الاتصال بجهاز البصمة ${safeIp}:${safePort} خلال ${timeoutMs}ms`));
        }, timeoutMs);

        socket.once('error', (err) => {
          if (connectTimer) clearTimeout(connectTimer);
          reject(err);
        });
        socket.connect(safePort, safeIp, () => {
          if (connectTimer) clearTimeout(connectTimer);
          resolve();
        });
      });

      const session = new FramedZkSocketSession(socket, timeoutMs);
      const connectResp = await session.sendCommand(ZK_CMD.CONNECT);
      if (connectResp.command !== ZK_CMD.ACK_OK && connectResp.command !== ZK_CMD.ACK_UNAUTH) {
        throw new Error(`رفض جهاز البصمة بدء الجلسة (رمز ${connectResp.command}).`);
      }

      let serialNumber = safeIp;
      try {
        const snResp = await session.sendCommand(
          ZK_CMD.OPTIONS_RRQ,
          Buffer.from('~SerialNumber\x00', 'ascii')
        );
        const snRaw = snResp.payload.toString('ascii').replace(/\x00/g, '').trim();
        const eqIdx = snRaw.indexOf('=');
        if (eqIdx >= 0 && snRaw.slice(eqIdx + 1).trim()) {
          serialNumber = snRaw.slice(eqIdx + 1).trim();
        } else if (snRaw) {
          serialNumber = snRaw;
        }
      } catch {
        serialNumber = safeIp;
      }

      const rawAttendance = await session.readLargeBuffer(ZK_CMD.ATTLOG_RRQ);
      const logs = parseZkAttendancePayload(rawAttendance, serialNumber);

      try {
        await session.sendCommand(ZK_CMD.EXIT);
      } catch {
        // Ignore disconnect packet failures
      }

      return {
        serialNumber,
        deviceIp: safeIp,
        devicePort: safePort,
        logs,
        elapsedMs: Date.now() - started,
      };
    } finally {
      if (connectTimer) clearTimeout(connectTimer);
      socket.removeAllListeners();
      socket.destroy();
    }
  }
}
