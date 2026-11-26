export const ZK_TCP_MAGIC = Buffer.from([0x50, 0x50, 0x82, 0x7d]);
export const ZK_USHORT_MAX = 65536;

export const ZK_CMD = {
  CONNECT: 1000,
  EXIT: 1001,
  ENABLE_DEVICE: 1002,
  DISABLE_DEVICE: 1003,
  OPTIONS_RRQ: 11,
  ATTLOG_RRQ: 13,
  PREPARE_DATA: 1500,
  DATA: 1501,
  FREE_DATA: 1502,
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

/**
 * Parses binary 40-byte TCP attendance log payload returned by `CMD_ATTLOG_RRQ`.
 */
export function parseZkAttendancePayload(payload: Buffer, serialNumber: string): ZkPunchRecord[] {
  if (payload.length < 40) return [];
  const data = payload.length % 40 === 4 ? payload.subarray(4) : payload;
  const records: ZkPunchRecord[] = [];
  const count = Math.floor(data.length / 40);

  for (let i = 0; i < count; i++) {
    const rec = data.subarray(i * 40, (i + 1) * 40);
    const rawUser = rec.subarray(2, 26);
    const nullIdx = rawUser.indexOf(0);
    const userId = rawUser.subarray(0, nullIdx >= 0 ? nullIdx : rawUser.length).toString('ascii').trim();
    if (!userId) continue;

    const verifyCode = String(rec[26] ?? 1);
    const packedTime = rec.readUInt32LE(27);
    const stateByte = rec[31] ?? 0;

    records.push({
      deviceUserId: userId,
      badgeNumber: userId,
      checkTime: decodeZkTimestamp(packedTime),
      checkType: stateByte === 1 || stateByte === 5 ? 'O' : 'I',
      verifyCode,
      sn: serialNumber,
      source: 'zkteco',
    });
  }

  return records;
}
