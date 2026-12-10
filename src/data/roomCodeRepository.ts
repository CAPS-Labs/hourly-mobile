import AsyncStorage from "@react-native-async-storage/async-storage";

import { normalizeCode } from "../domain/codes";
import { randomCode } from "../domain/randomCode";

/**
 * A room code an administrator shows at the door. Anyone who scans or types it
 * can register a new account; an existing account signs in with its own
 * single-use code instead. There is no server here, so the code lives on this
 * phone, where it is read by the entry screen.
 */
export type RoomCode = {
  /** Normalized: no hyphens, with letters the door reads as digits folded. */
  code: string;
  host: string;
  /** How many people the open room admits. */
  places: number;
  /** Epoch milliseconds. */
  expiresAt: number;
};

const STORAGE_KEY = "hourly.roomCodes.v1";

/** One operation at a time, so two quick taps cannot read the same store. */
let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const run = queue.then(operation, operation);

  queue = run.then(
    () => undefined,
    () => undefined
  );

  return run;
}

function isRoomCode(value: unknown): value is RoomCode {
  const room = value as Partial<RoomCode> | null;

  return Boolean(
    room &&
      typeof room.code === "string" &&
      room.code &&
      typeof room.host === "string" &&
      typeof room.places === "number" &&
      room.places > 0 &&
      typeof room.expiresAt === "number"
  );
}

/** Live codes only: an expired room is closed to everyone. */
async function readAll(): Promise<RoomCode[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);

  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      return [];
    }

    const now = Date.now();

    return parsed.filter(isRoomCode).filter((room) => room.expiresAt > now);
  } catch {
    // A half-written or hand-edited value is worth less than no codes at all.
    return [];
  }
}

async function writeAll(rooms: RoomCode[]) {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(rooms));
}

export const roomCodeRepository = {
  /**
   * A fresh room code for this server. Any earlier code for the same host is
   * dropped, so only the one on the door screen is good.
   */
  issue: (input: { host: string; minutes: number; places: number }): Promise<RoomCode> =>
    enqueue(async () => {
      const live = await readAll();
      const taken = new Set(live.map((room) => room.code));
      let code = await randomCode();

      while (taken.has(code)) {
        code = await randomCode();
      }

      const now = Date.now();
      const room: RoomCode = {
        code,
        host: input.host,
        places: input.places,
        expiresAt: now + input.minutes * 60_000,
      };

      await writeAll([...live.filter((entry) => entry.host !== input.host), room]);

      return room;
    }),

  /** The open room for this server, or null when there is none. */
  read: (host: string): Promise<RoomCode | null> =>
    enqueue(async () => {
      const live = await readAll();
      return live.find((room) => room.host === host) ?? null;
    }),

  /** What the entry screen checks: a code that is still open on this server. */
  find: (code: string, host: string): Promise<RoomCode | null> =>
    enqueue(async () => {
      const normalized = normalizeCode(code);
      const live = await readAll();
      return live.find((room) => room.code === normalized && room.host === host) ?? null;
    }),

  /** Shuts the room: the code stops working before it would expire. */
  close: (host: string): Promise<void> =>
    enqueue(async () => {
      const live = await readAll();
      const remaining = live.filter((room) => room.host !== host);

      if (remaining.length !== live.length) {
        await writeAll(remaining);
      }
    }),
};
