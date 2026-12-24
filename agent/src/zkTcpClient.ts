import net from 'node:net';
import {
  ZK_CMD,
  ZK_USHORT_MAX,
  ZkError,
  encodeTcpZkPacket,
  makeCommKey,
  parseZkAttendance,
  parseZkUsers,
  tryDecodeTcpZkFrame,
  zkAttendanceRecordSize,
  type ZkPacket,
  type ZkPunchRecord,
} from './zkProtocol.js';

export type { ZkPunchRecord };

export interface ZkTarget {
  ip: string;
  port: number;
  /** Communication password set on the device; empty when none. */
  commKey: string;
  timeoutMs: number;
}

export interface ZkDeviceInfo {
  serialNumber: string;
  model: string;
  logCount: number;
}

export interface ZkFetchResult extends ZkDeviceInfo {
  logs: ZkPunchRecord[];
}

export interface ZkAttendanceSource {
  /** Connects and reads the device's identity and counters only. */
  probe(target: ZkTarget): Promise<ZkDeviceInfo>;
  fetchAttendanceLogs(target: ZkTarget): Promise<ZkFetchResult>;
}

const READ_CHUNK_BYTES = 0xffc0;
const MAX_LOG_BYTES = 64 * 1024 * 1024;

/** The agent runs inside the company's network and connects nowhere else, whatever address it is given. */
export function isLocalNetworkIp(ip: string, allowLoopback = false): boolean {
  if (net.isIPv4(ip) === false) return false;
  const [a, b] = ip.split('.').map(Number);
  if (a === 127) return allowLoopback;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

function connectError(err: NodeJS.ErrnoException, target: ZkTarget): ZkError {
  return err.code === 'ECONNREFUSED'
    ? new ZkError('REFUSED', `العنوان ${target.ip} يستجيب، لكن لا يوجد جهاز بصمة على المنفذ ${target.port}.`)
    : new ZkError('UNREACHABLE', `لا يمكن الوصول إلى الجهاز ${target.ip}:${target.port} من هذا الكمبيوتر.`);
}

class ZkSession {
  private rx: Buffer = Buffer.alloc(0);
  private waiting: { resolve: (pkt: ZkPacket) => void; reject: (err: Error) => void } | null = null;
  private failure: Error | null = null;
  private replyId = ZK_USHORT_MAX - 1;
  sessionId = 0;

  constructor(
    private readonly socket: net.Socket,
    private readonly timeoutMs: number
  ) {
    socket.on('data', (chunk: Buffer) => {
      this.rx = Buffer.concat([this.rx, chunk]);
      this.deliver();
    });
    socket.on('error', () => this.fail(new ZkError('TIMEOUT', 'انقطع الاتصال بجهاز البصمة أثناء القراءة.')));
    socket.on('close', () => this.fail(new ZkError('TIMEOUT', 'أغلق جهاز البصمة الاتصال أثناء القراءة.')));
  }

  private fail(err: Error): void {
    this.failure ??= err;
    const waiting = this.waiting;
    this.waiting = null;
    waiting?.reject(err);
  }

  private take(): ZkPacket | null {
    let decoded: ReturnType<typeof tryDecodeTcpZkFrame>;
    try {
      decoded = tryDecodeTcpZkFrame(this.rx);
    } catch {
      throw new ZkError('NOT_ZK', 'الجهاز على هذا العنوان ليس جهاز بصمة ZKTeco.');
    }
    if (!decoded) return null;
    this.rx = decoded.rest;
    return decoded.packet;
  }

  private deliver(): void {
    if (!this.waiting) return;
    try {
      const packet = this.take();
      if (!packet) return;
      const waiting = this.waiting;
      this.waiting = null;
      waiting.resolve(packet);
    } catch (err) {
      this.fail(err as Error);
    }
  }

  async next(timeoutMs = this.timeoutMs): Promise<ZkPacket> {
    const ready = this.take();
    if (ready) return ready;
    if (this.failure) throw this.failure;
    return new Promise<ZkPacket>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting = null;
        reject(new ZkError('TIMEOUT', 'لم يرد جهاز البصمة في الوقت المحدد.'));
      }, timeoutMs);
      this.waiting = {
        resolve: (pkt) => {
          clearTimeout(timer);
          resolve(pkt);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      };
    });
  }

  async send(command: number, payload: Buffer = Buffer.alloc(0)): Promise<ZkPacket> {
    this.replyId = (this.replyId + 1) % ZK_USHORT_MAX;
    this.socket.write(encodeTcpZkPacket(command, this.sessionId, this.replyId, payload));
    return this.next();
  }

  /** The rest of an answer that announced its size: data packets, then an acknowledgement. */
  private async collect(first: ZkPacket): Promise<Buffer> {
    if (first.command === ZK_CMD.DATA || first.command === ZK_CMD.ACK_DATA) return first.payload;
    if (first.command !== ZK_CMD.PREPARE_DATA || first.payload.length < 4) {
      throw new ZkError('UNKNOWN_FORMAT', `رد غير متوقع من جهاز البصمة (${first.command}).`);
    }
    const size = first.payload.readUInt32LE(0);
    if (size > MAX_LOG_BYTES) throw new ZkError('UNKNOWN_FORMAT', 'حجم سجل الجهاز غير معقول.');
    const chunks: Buffer[] = [];
    let received = 0;
    while (received < size) {
      const pkt = await this.next();
      if (pkt.command !== ZK_CMD.DATA) {
        throw new ZkError('UNKNOWN_FORMAT', `انقطعت بيانات جهاز البصمة (${pkt.command}).`);
      }
      chunks.push(pkt.payload);
      received += pkt.payload.length;
    }
    // Most devices close the transfer with an acknowledgement; the ones that do not are not waited for long.
    await this.next(Math.min(this.timeoutMs, 700)).catch((err: unknown) => {
      if (this.failure) throw err;
    });
    return Buffer.concat(chunks).subarray(0, size);
  }

  /** Reads a table through the device's buffer; older devices without one answer the plain request. */
  async readTable(command: number, kind = 0): Promise<Buffer> {
    const request = Buffer.alloc(11);
    request.writeInt8(1, 0);
    request.writeInt16LE(command, 1);
    request.writeInt32LE(kind, 3);
    const prepared = await this.send(ZK_CMD.PREPARE_BUFFER, request);

    if (prepared.command === ZK_CMD.DATA) return prepared.payload;
    if (prepared.command !== ZK_CMD.ACK_OK || prepared.payload.length < 5) {
      const plain = await this.send(command, kind ? Buffer.from([kind]) : Buffer.alloc(0));
      return this.collect(plain);
    }

    const size = prepared.payload.readUInt32LE(1);
    if (size > MAX_LOG_BYTES) throw new ZkError('UNKNOWN_FORMAT', 'حجم سجل الجهاز غير معقول.');
    const chunks: Buffer[] = [];
    for (let start = 0; start < size; ) {
      const range = Buffer.alloc(8);
      range.writeInt32LE(start, 0);
      range.writeInt32LE(Math.min(READ_CHUNK_BYTES, size - start), 4);
      const chunk = await this.collect(await this.send(ZK_CMD.READ_BUFFER, range));
      if (chunk.length === 0) throw new ZkError('UNKNOWN_FORMAT', 'أرسل جهاز البصمة سجلاً ناقصاً.');
      chunks.push(chunk);
      start += chunk.length;
    }
    await this.send(ZK_CMD.FREE_DATA);
    return Buffer.concat(chunks);
  }

  async option(name: string): Promise<string> {
    const resp = await this.send(ZK_CMD.OPTIONS_RRQ, Buffer.from(`${name}\0`, 'ascii'));
    if (resp.command !== ZK_CMD.ACK_OK) return '';
    const raw = resp.payload.toString('latin1').split('\0')[0];
    return raw.slice(raw.indexOf('=') + 1).trim();
  }

  async counters(): Promise<{ users: number; logs: number }> {
    const resp = await this.send(ZK_CMD.GET_FREE_SIZES);
    if (resp.command !== ZK_CMD.ACK_OK || resp.payload.length < 36) {
      throw new ZkError('UNKNOWN_FORMAT', 'لم يرسل جهاز البصمة عدد السجلات.');
    }
    return { users: resp.payload.readUInt32LE(16), logs: resp.payload.readUInt32LE(32) };
  }
}

async function withSession<T>(target: ZkTarget, work: (session: ZkSession) => Promise<T>): Promise<T> {
  const socket = new net.Socket();
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(connectError(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }), target)),
        target.timeoutMs
      );
      socket.once('error', (err) => {
        clearTimeout(timer);
        reject(connectError(err, target));
      });
      socket.connect(target.port, target.ip, () => {
        clearTimeout(timer);
        resolve();
      });
    });
    socket.removeAllListeners('error');

    const session = new ZkSession(socket, target.timeoutMs);
    const hello = await session.send(ZK_CMD.CONNECT);
    session.sessionId = hello.sessionId;
    if (hello.command === ZK_CMD.ACK_UNAUTH) {
      if (!target.commKey) {
        throw new ZkError('COMM_KEY_REQUIRED', 'الجهاز محمي بكلمة مرور اتصال (Comm Key). اكتبها في بيانات الجهاز.');
      }
      const auth = await session.send(ZK_CMD.AUTH, makeCommKey(Number(target.commKey), session.sessionId));
      if (auth.command !== ZK_CMD.ACK_OK) {
        throw new ZkError('COMM_KEY_WRONG', 'كلمة مرور الاتصال (Comm Key) غير صحيحة.');
      }
    } else if (hello.command !== ZK_CMD.ACK_OK) {
      throw new ZkError('NOT_ZK', `رفض الجهاز بدء الاتصال (${hello.command}).`);
    }

    const result = await work(session);
    await session.send(ZK_CMD.EXIT).catch(() => undefined);
    return result;
  } finally {
    socket.removeAllListeners();
    socket.on('error', () => undefined);
    socket.destroy();
  }
}

async function readInfo(session: ZkSession, target: ZkTarget): Promise<ZkDeviceInfo & { users: number }> {
  const serialNumber = (await session.option('~SerialNumber')) || target.ip;
  const model = await session.option('~DeviceName');
  const { users, logs } = await session.counters();
  return { serialNumber, model, users, logCount: logs };
}

/** Reads punches from ZKTeco devices over TCP. It never writes to the device or clears its log. */
export class TcpZkAttendanceSource implements ZkAttendanceSource {
  constructor(private readonly allowLoopback = false) {}

  private check(target: ZkTarget): void {
    if (!isLocalNetworkIp(target.ip, this.allowLoopback)) {
      throw new ZkError('BAD_ADDRESS', `العنوان ${target.ip} ليس داخل شبكة محلية.`);
    }
  }

  async probe(target: ZkTarget): Promise<ZkDeviceInfo> {
    this.check(target);
    return withSession(target, async (session) => {
      const { serialNumber, model, logCount } = await readInfo(session, target);
      return { serialNumber, model, logCount };
    });
  }

  async fetchAttendanceLogs(target: ZkTarget): Promise<ZkFetchResult> {
    this.check(target);
    return withSession(target, async (session) => {
      const { serialNumber, model, users, logCount } = await readInfo(session, target);
      if (logCount === 0) return { serialNumber, model, logCount, logs: [] };
      const raw = await session.readTable(ZK_CMD.ATTLOG_RRQ);
      const userRefs =
        zkAttendanceRecordSize(raw, logCount) === 8
          ? parseZkUsers(await session.readTable(ZK_CMD.USERTEMP_RRQ, 5), users)
          : [];
      return { serialNumber, model, logCount, logs: parseZkAttendance(raw, logCount, serialNumber, userRefs) };
    });
  }
}
