import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * An account made through a room code, waiting for an administrator in the
 * room to approve it. The reference design keeps this on the server; with no
 * server, the request lives on this phone so the admit screen can decide it and
 * the waiting screen can read the decision back.
 */
export type RegistrationStatus = "waiting" | "approved" | "denied";

export type RegistrationRequest = {
  id: string;
  host: string;
  /** The membership id the new account will have. */
  userId: string;
  displayName: string;
  deviceLabel: string;
  /** Epoch milliseconds. */
  requestedAt: number;
  /** Epoch milliseconds. */
  expiresAt: number;
  status: RegistrationStatus;
};

const STORAGE_KEY = "hourly.registrationRequests.v1";
const SEEDED_KEY = "hourly.registrationRequests.seeded.v1";

/**
 * Two people already at the door when the app ships, so the admit screen has
 * something to decide during a demo. They are seeds, like the roster and the
 * calendar; the real list grows from registrations made with a room code.
 */
function seedsFor(host: string, now: number): RegistrationRequest[] {
  return [
    {
      id: "seed-maya",
      host,
      userId: "0901",
      displayName: "Maya Chen",
      deviceLabel: "iPhone",
      requestedAt: now - 12 * 60_000,
      expiresAt: now + 23 * 60 * 60_000,
      status: "waiting",
    },
    {
      id: "seed-luis",
      host,
      userId: "0902",
      displayName: "Luis Ortega",
      deviceLabel: "Android phone",
      requestedAt: now - 4 * 60_000,
      expiresAt: now + 23 * 60 * 60_000,
      status: "waiting",
    },
  ];
}

let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const run = queue.then(operation, operation);

  queue = run.then(
    () => undefined,
    () => undefined
  );

  return run;
}

function isRequest(value: unknown): value is RegistrationRequest {
  const request = value as Partial<RegistrationRequest> | null;

  return Boolean(
    request &&
      typeof request.id === "string" &&
      request.id &&
      typeof request.host === "string" &&
      typeof request.userId === "string" &&
      request.userId &&
      typeof request.displayName === "string" &&
      typeof request.deviceLabel === "string" &&
      typeof request.requestedAt === "number" &&
      typeof request.expiresAt === "number" &&
      (request.status === "waiting" ||
        request.status === "approved" ||
        request.status === "denied")
  );
}

async function readAll(): Promise<RegistrationRequest[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);

  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(isRequest);
  } catch {
    return [];
  }
}

async function writeAll(requests: RegistrationRequest[]) {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(requests));
}

/** Adds the demo requests once per install, before the first decision. */
async function withSeeds(requests: RegistrationRequest[], host: string) {
  const seeded = await AsyncStorage.getItem(SEEDED_KEY);

  if (seeded || requests.length > 0) {
    return requests;
  }

  const next = [...requests, ...seedsFor(host, Date.now())];
  await writeAll(next);
  await AsyncStorage.setItem(SEEDED_KEY, host);

  return next;
}

export const registrationRequestRepository = {
  /** Records a new account waiting on approval. */
  create: (input: {
    host: string;
    userId: string;
    displayName: string;
    deviceLabel: string;
    expiresAt: number;
  }): Promise<RegistrationRequest> =>
    enqueue(async () => {
      const live = await withSeeds(await readAll(), input.host);
      const request: RegistrationRequest = {
        ...input,
        id: `${input.userId}-${Date.now()}`,
        requestedAt: Date.now(),
        status: "waiting",
      };

      await writeAll([...live, request]);

      return request;
    }),

  get: (id: string): Promise<RegistrationRequest | null> =>
    enqueue(async () => {
      const live = await readAll();
      return live.find((request) => request.id === id) ?? null;
    }),

  /** Requests still waiting, oldest first, for the admit screen. */
  listWaiting: (host: string): Promise<RegistrationRequest[]> =>
    enqueue(async () => {
      const now = Date.now();
      const live = await withSeeds(await readAll(), host);

      return live
        .filter(
          (request) =>
            request.host === host && request.status === "waiting" && request.expiresAt > now
        )
        .sort((left, right) => left.requestedAt - right.requestedAt);
    }),

  /**
   * Approves or denies one waiting request; null when it is gone or an
   * administrator already decided it, so the first decision stands.
   */
  decide: (
    id: string,
    status: Exclude<RegistrationStatus, "waiting">
  ): Promise<RegistrationRequest | null> =>
    enqueue(async () => {
      const live = await readAll();
      const request = live.find((entry) => entry.id === id);

      if (!request || request.status !== "waiting") {
        return null;
      }

      const decided: RegistrationRequest = { ...request, status };
      await writeAll(live.map((entry) => (entry.id === id ? decided : entry)));

      return decided;
    }),
};
