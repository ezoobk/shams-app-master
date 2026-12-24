export const ZK_TCP_MAGIC = Buffer.from([0x50, 0x50, 0x82, 0x7d]);
export const ZK_USHORT_MAX = 65536;

export const ZK_CMD = {
  CONNECT: 1000,
  EXIT: 1001,
  ENABLE_DEVICE: 1002,
  DISABLE_DEVICE: 1003,
  AUTH: 1102,
  USERTEMP_RRQ: 9,
  OPTIONS_RRQ: 11,
  ATTLOG_RRQ: 13,
  GET_FREE_SIZES: 50,
  PREPARE_DATA: 1500,
  DATA: 1501,
  FREE_DATA: 1502,
  PREPARE_BUFFER: 1503,
  READ_BUFFER: 1504,
  ACK_OK: 2000,
  ACK_ERROR: 2001,
  ACK_DATA: 2002,
  ACK_UNAUTH: 2005,
} as const;

export interface ZkPacket {
  command: number;
  checksum: number;
  sessionId: number;
  replyId: number;
  payload: Buffer;
}

export interface ZkPunchRecord {
  deviceUserId: string;
  badgeNumber: string;
  checkTime: string;
  checkType: 'I' | 'O';
  verifyCode: string;
  sn: string;
  source: string;
}

/**
 * Computes standard ZKTeco 16-bit one's complement unsigned packet checksum.
 */
export function computeZkChecksum(packetBody: Buffer): number {
  let sum = 0;
  for (let i = 0; i < packetBody.length; i += 2) {
    if (i === 2) continue; // checksum slot treated as 0
    const word = i + 1 < packetBody.length ? packetBody.readUInt16LE(i) : packetBody[i];
    sum += word;
    if (sum > 0xffff) {
      sum = (sum & 0xffff) + 1;
    }
  }
  return (~sum) & 0xffff;
}

/**
 * Frames a ZKTeco TCP packet (`0x50 0x50 0x82 0x7d` + uint32 length + 8B header + payload).
 */
export function encodeTcpZkPacket(
  command: number,
  sessionId: number,
  replyId: number,
  payload: Buffer = Buffer.alloc(0)
): Buffer {
  const body = Buffer.allocUnsafe(8 + payload.length);
  body.writeUInt16LE(command & 0xffff, 0);
  body.writeUInt16LE(0, 2);
  body.writeUInt16LE(sessionId & 0xffff, 4);
  body.writeUInt16LE(replyId & 0xffff, 6);
  if (payload.length > 0) {
    payload.copy(body, 8);
  }
  const chksum = computeZkChecksum(body);
  body.writeUInt16LE(chksum, 2);

  const frame = Buffer.allocUnsafe(8 + body.length);
  ZK_TCP_MAGIC.copy(frame, 0);
  frame.writeUInt32LE(body.length, 4);
  body.copy(frame, 8);
  return frame;
}

/**
 * Attempts to read one complete ZKTeco TCP frame from an accumulated socket buffer.
 */
export function tryDecodeTcpZkFrame(buffer: Buffer): { packet: ZkPacket; rest: Buffer } | null {
  if (buffer.length < 8) return null;
  if (!buffer.subarray(0, 4).equals(ZK_TCP_MAGIC)) {
    throw new Error('استجابة غير صالحة من جهاز ZKTeco (ترويسة TCP غير متطابقة).');
  }
  const bodyLength = buffer.readUInt32LE(4);
  if (bodyLength < 8 || bodyLength > 16 * 1024 * 1024) {
    throw new Error(`طول حزمة ZKTeco غير صالح: ${bodyLength}`);
  }
  if (buffer.length < 8 + bodyLength) return null;

  const body = buffer.subarray(8, 8 + bodyLength);
  const rest = buffer.subarray(8 + bodyLength);
  return {
    packet: {
      command: body.readUInt16LE(0),
      checksum: body.readUInt16LE(2),
      sessionId: body.readUInt16LE(4),
      replyId: body.readUInt16LE(6),
      payload: Buffer.from(body.subarray(8)),
    },
    rest,
  };
}

/**
 * Decodes ZKTeco packed 32-bit attendance timestamp into `'YYYY-MM-DD HH:MM:SS'`.
 */
export function decodeZkTimestamp(packed: number): string {
  const sec = packed % 60;
  let rem = Math.floor(packed / 60);
  const min = rem % 60;
  rem = Math.floor(rem / 60);
  const hour = rem % 24;
  rem = Math.floor(rem / 24);
  const day = (rem % 31) + 1;
  rem = Math.floor(rem / 31);
  const month = (rem % 12) + 1;
  const year = Math.floor(rem / 12) + 2000;

  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)} ${pad(hour)}:${pad(min)}:${pad(sec)}`;
}

/**
 * Encodes `'YYYY-MM-DD HH:MM:SS'` into ZKTeco packed 32-bit timestamp (used by protocol tests/fixtures).
 */
export function encodeZkTimestamp(
  year: number,
  month: number,
  day: number,
  hour: number,
  min: number,
  sec: number
): number {
  return (
    ((((year - 2000) * 12 + (month - 1)) * 31 + (day - 1)) * 24 + hour) * 3600 +
    min * 60 +
    sec
  );
}

export type ZkErrorCode =
  | 'UNREACHABLE'
  | 'REFUSED'
  | 'COMM_KEY_REQUIRED'
  | 'COMM_KEY_WRONG'
  | 'NOT_ZK'
  | 'TIMEOUT'
  | 'BAD_ADDRESS'
  | 'UNKNOWN_FORMAT'
  | 'UNKNOWN';

/** A device failure with a code the site can explain to the company admin. */
export class ZkError extends Error {
  readonly code: ZkErrorCode;
  constructor(code: ZkErrorCode, message: string) {
    super(message);
    this.name = 'ZkError';
    this.code = code;
  }
}

/** The 4 bytes that prove knowledge of the device's communication password for this session. */
export function makeCommKey(commKey: number, sessionId: number, ticks = 50): Buffer {
  let reversed = 0;
  for (let i = 0; i < 32; i += 1) reversed = ((reversed << 1) | ((commKey >>> i) & 1)) >>> 0;
  const k = Buffer.alloc(4);
  k.writeUInt32LE((reversed + sessionId) >>> 0, 0);
  const mixed = [k[0] ^ 0x5a, k[1] ^ 0x4b, k[2] ^ 0x53, k[3] ^ 0x4f]; // «ZKSO»
  const t = ticks & 0xff;
  return Buffer.from([mixed[2] ^ t, mixed[3] ^ t, t, mixed[1] ^ t]);
}

export interface ZkUserRef {
  uid: number;
  userId: string;
}

const cString = (buf: Buffer): string => {
  const end = buf.indexOf(0);
  return buf.subarray(0, end >= 0 ? end : buf.length).toString('latin1').trim();
};

/**
 * The record length that fits both the bytes received and the number of records the device reported.
 * A punch or two may be added between the two answers, so the nearest fit wins.
 */
function pickRecordSize(total: number, expected: number, sizes: readonly number[]): number | null {
  let best: { size: number; off: number } | null = null;
  for (const size of sizes) {
    if (total % size !== 0) continue;
    const off = Math.abs(total / size - expected);
    if (off <= 5 && (!best || off < best.off)) best = { size, off };
  }
  return best?.size ?? null;
}

/** Drops the 4-byte length that precedes the records. */
function recordsPart(payload: Buffer): Buffer {
  if (payload.length < 4) return Buffer.alloc(0);
  const declared = payload.readUInt32LE(0);
  return payload.subarray(4, 4 + Math.min(declared, payload.length - 4));
}

/** User list: needed only by older devices whose punches carry the internal number instead of the user's. */
export function parseZkUsers(payload: Buffer, expected: number): ZkUserRef[] {
  const data = recordsPart(payload);
  const size = pickRecordSize(data.length, expected, [72, 28]);
  if (size === null) throw new ZkError('UNKNOWN_FORMAT', 'صيغة قائمة الموظفين في الجهاز غير معروفة.');
  const users: ZkUserRef[] = [];
  for (let at = 0; at < data.length; at += size) {
    const rec = data.subarray(at, at + size);
    users.push({ uid: rec.readUInt16LE(0), userId: size === 72 ? cString(rec.subarray(48, 72)) : String(rec.readUInt32LE(24)) });
  }
  return users;
}

/** Punch records come in three lengths, by device age: 40, 16 or 8 bytes. */
export function zkAttendanceRecordSize(payload: Buffer, expected: number): 40 | 16 | 8 {
  const size = pickRecordSize(recordsPart(payload).length, expected, [40, 16, 8]);
  if (size === null) {
    throw new ZkError('UNKNOWN_FORMAT', `صيغة سجل البصمات غير معروفة (${payload.length} بايت لعدد ${expected}).`);
  }
  return size as 40 | 16 | 8;
}

export function parseZkAttendance(
  payload: Buffer,
  expected: number,
  serialNumber: string,
  users: readonly ZkUserRef[] = []
): ZkPunchRecord[] {
  const size = zkAttendanceRecordSize(payload, expected);
  const data = recordsPart(payload);
  const userByUid = new Map(users.map((u) => [u.uid, u.userId]));
  const records: ZkPunchRecord[] = [];

  for (let at = 0; at < data.length; at += size) {
    const rec = data.subarray(at, at + size);
    let userId: string;
    let verify: number;
    let packed: number;
    let state: number;
    if (size === 40) {
      userId = cString(rec.subarray(2, 26));
      verify = rec[26];
      packed = rec.readUInt32LE(27);
      state = rec[31];
    } else if (size === 16) {
      userId = String(rec.readUInt32LE(0));
      packed = rec.readUInt32LE(4);
      verify = rec[8];
      state = rec[9];
    } else {
      const uid = rec.readUInt16LE(0);
      userId = userByUid.get(uid) ?? String(uid);
      verify = rec[2];
      packed = rec.readUInt32LE(3);
      state = rec[7];
    }
    if (!userId) continue;
    // Anything else here means the bytes were cut in the wrong places: better an error than wrong punches.
    if (!/^[\x21-\x7e]{1,24}$/.test(userId)) {
      throw new ZkError('UNKNOWN_FORMAT', 'تعذر فهم أرقام الموظفين في سجل الجهاز.');
    }
    records.push({
      deviceUserId: userId,
      badgeNumber: userId,
      checkTime: decodeZkTimestamp(packed),
      checkType: state === 1 || state === 5 ? 'O' : 'I',
      verifyCode: String(verify),
      sn: serialNumber,
      source: 'zkteco',
    });
  }
  return records;
}
