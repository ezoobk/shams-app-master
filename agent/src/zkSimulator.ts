import net, { type AddressInfo } from 'node:net';
import { ZK_CMD, encodeTcpZkPacket, encodeZkTimestamp, makeCommKey, tryDecodeTcpZkFrame } from './zkProtocol.js';

export interface SimPunch {
  user: string;
  /** «YYYY-MM-DD HH:MM:SS» */
  time: string;
  state?: number;
}

export interface SimOptions {
  serial: string;
  punches: SimPunch[];
  recordSize?: 40 | 16 | 8;
  /** Older firmware without the read buffer. */
  plainOnly?: boolean;
  commKey?: string;
  /** Splits every reply into small TCP pieces, as a slow network does. */
  fragment?: boolean;
}

export interface ZkSimulator {
  port: number;
  options: SimOptions;
  connections: () => number;
  close: () => Promise<void>;
}

const packTime = (time: string): number => {
  const [y, mo, d, h, mi, s] = time.split(/[- :]/).map(Number);
  return encodeZkTimestamp(y, mo, d, h, mi, s);
};

const withLength = (data: Buffer): Buffer => {
  const head = Buffer.alloc(4);
  head.writeUInt32LE(data.length, 0);
  return Buffer.concat([head, data]);
};

/** Internal number of a user on the simulated device: never the number on the badge. */
const uidOf = (users: string[], user: string): number => users.indexOf(user) + 1;

function attendanceTable({ punches, recordSize = 40 }: SimOptions, users: string[]): Buffer {
  return withLength(
    Buffer.concat(
      punches.map(({ user, time, state = 0 }) => {
        const rec = Buffer.alloc(recordSize);
        if (recordSize === 40) {
          rec.writeUInt16LE(uidOf(users, user), 0);
          rec.write(user, 2, 'ascii');
          rec[26] = 1;
          rec.writeUInt32LE(packTime(time), 27);
          rec[31] = state;
        } else if (recordSize === 16) {
          rec.writeUInt32LE(Number(user), 0);
          rec.writeUInt32LE(packTime(time), 4);
          rec[8] = 1;
          rec[9] = state;
        } else {
          rec.writeUInt16LE(uidOf(users, user), 0);
          rec[2] = 1;
          rec.writeUInt32LE(packTime(time), 3);
          rec[7] = state;
        }
        return rec;
      })
    )
  );
}

function userTable({ recordSize = 40 }: SimOptions, users: string[]): Buffer {
  return withLength(
    Buffer.concat(
      users.map((user) => {
        const rec = Buffer.alloc(recordSize === 40 ? 72 : 28);
        rec.writeUInt16LE(uidOf(users, user), 0);
        if (recordSize === 40) rec.write(user, 48, 'ascii');
        else rec.writeUInt32LE(Number(user), 24);
        return rec;
      })
    )
  );
}

/** A fake ZKTeco device on 127.0.0.1, for the checks only. `options` may be changed while it runs. */
export async function startZkSimulator(options: SimOptions): Promise<ZkSimulator> {
  const sockets = new Set<net.Socket>();
  let connections = 0;

  const server = net.createServer((socket) => {
    connections += 1;
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => undefined);
    const session = 4242;
    let authorized = !options.commKey;
    let buffered: Buffer = Buffer.alloc(0);
    let rx: Buffer = Buffer.alloc(0);

    const reply = (command: number, replyId: number, payload?: Buffer): void => {
      const frame = encodeTcpZkPacket(command, session, replyId, payload);
      if (!options.fragment) {
        socket.write(frame);
        return;
      }
      for (let at = 0; at < frame.length; at += 7) socket.write(frame.subarray(at, at + 7));
    };
    const stream = (replyId: number, data: Buffer): void => {
      const size = Buffer.alloc(4);
      size.writeUInt32LE(data.length, 0);
      reply(ZK_CMD.PREPARE_DATA, replyId, size);
      for (let at = 0; at < data.length; at += 1000) reply(ZK_CMD.DATA, replyId, data.subarray(at, at + 1000));
      reply(ZK_CMD.ACK_OK, replyId);
    };

    socket.on('data', (chunk) => {
      rx = Buffer.concat([rx, chunk]);
      for (;;) {
        const decoded = tryDecodeTcpZkFrame(rx);
        if (!decoded) return;
        rx = decoded.rest;
        const { command, replyId, payload } = decoded.packet;
        const users = [...new Set(options.punches.map((p) => p.user))];
        const table = (cmd: number): Buffer =>
          cmd === ZK_CMD.USERTEMP_RRQ ? userTable(options, users) : attendanceTable(options, users);

        if (command === ZK_CMD.CONNECT) reply(authorized ? ZK_CMD.ACK_OK : ZK_CMD.ACK_UNAUTH, replyId);
        else if (command === ZK_CMD.AUTH) {
          authorized = payload.equals(makeCommKey(Number(options.commKey), session));
          reply(authorized ? ZK_CMD.ACK_OK : ZK_CMD.ACK_UNAUTH, replyId);
        } else if (!authorized) reply(ZK_CMD.ACK_UNAUTH, replyId);
        else if (command === ZK_CMD.OPTIONS_RRQ) {
          const name = payload.toString('ascii').split('\0')[0];
          reply(ZK_CMD.ACK_OK, replyId, Buffer.from(`${name}=${name === '~SerialNumber' ? options.serial : 'F18/ID'}\0`));
        } else if (command === ZK_CMD.GET_FREE_SIZES) {
          const sizes = Buffer.alloc(80);
          sizes.writeInt32LE(users.length, 16);
          sizes.writeInt32LE(options.punches.length, 32);
          reply(ZK_CMD.ACK_OK, replyId, sizes);
        } else if (command === ZK_CMD.PREPARE_BUFFER && !options.plainOnly) {
          buffered = table(payload.readInt16LE(1));
          const answer = Buffer.alloc(9);
          answer.writeUInt32LE(buffered.length, 1);
          // Short tables come back at once, long ones are read in pieces.
          if (buffered.length < 500) reply(ZK_CMD.DATA, replyId, buffered);
          else reply(ZK_CMD.ACK_OK, replyId, answer);
        } else if (command === ZK_CMD.READ_BUFFER) {
          const start = payload.readInt32LE(0);
          stream(replyId, buffered.subarray(start, start + payload.readInt32LE(4)));
        } else if (command === ZK_CMD.ATTLOG_RRQ || command === ZK_CMD.USERTEMP_RRQ) stream(replyId, table(command));
        else if (command === ZK_CMD.EXIT || command === ZK_CMD.FREE_DATA) reply(ZK_CMD.ACK_OK, replyId);
        else reply(ZK_CMD.ACK_ERROR, replyId);
      }
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  return {
    port: (server.address() as AddressInfo).port,
    options,
    connections: () => connections,
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
