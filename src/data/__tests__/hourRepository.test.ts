import type { HourEntry } from "../../types/models";

type StorageModule = typeof import("@react-native-async-storage/async-storage");
type RepositoryModule = typeof import("../hourRepository");

declare const require: (path: string) => unknown;

const STORAGE_KEY = "hourly.hours.v1";

const entry = (overrides: Partial<HourEntry> = {}): HourEntry => ({
  id: 1,
  userId: "u1",
  hours: 2,
  projectId: 1,
  projectName: "",
  notes: "",
  createdAt: "2026-12-20T10:00:00.000Z",
  ...overrides,
});

function loadModules() {
  jest.resetModules();
  const storage = require("@react-native-async-storage/async-storage") as StorageModule["default"];
  const repository = (require("../hourRepository") as RepositoryModule).hourRepository;

  return { storage, repository };
}

describe("hourRepository", () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  it("lists saved entries newest first and keeps each user separate", async () => {
    const { storage, repository } = loadModules();
    await storage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        entry({ id: 1, userId: "u1", createdAt: "2026-12-20T10:00:00.000Z" }),
        entry({ id: 2, userId: "u2", createdAt: "2026-12-21T10:00:00.000Z" }),
        entry({ id: 3, userId: "u1", createdAt: "2026-12-22T10:00:00.000Z" }),
      ])
    );

    await expect(repository.list("u1")).resolves.toMatchObject([{ id: 3 }, { id: 1 }]);
    await expect(repository.listAll()).resolves.toMatchObject([{ id: 3 }, { id: 2 }, { id: 1 }]);
  });

  it("submits entries with unique increasing ids and persists them", async () => {
    const { storage, repository } = loadModules();
    await storage.setItem(STORAGE_KEY, JSON.stringify([entry({ id: 7 })]));

    const first = await repository.submit("u1", {
      hours: 1.5,
      projectId: null,
      projectName: "Community garden",
      notes: "Weeding",
    });
    const second = await repository.submit("u2", {
      hours: 3,
      projectId: 2,
      projectName: "",
      notes: "",
    });

    expect(first).toMatchObject({ id: 8, userId: "u1", hours: 1.5 });
    expect(second).toMatchObject({ id: 9, userId: "u2", hours: 3 });
    const stored = JSON.parse((await storage.getItem(STORAGE_KEY)) ?? "[]");
    expect(stored.map((row: HourEntry) => row.id)).toEqual([9, 8, 7]);
  });

  it("removes every entry for one user and leaves the others", async () => {
    const { storage, repository } = loadModules();
    await storage.setItem(
      STORAGE_KEY,
      JSON.stringify([entry({ id: 1, userId: "u1" }), entry({ id: 2, userId: "u2" })])
    );

    await repository.removeForUser("u1");

    await expect(repository.listAll()).resolves.toMatchObject([{ id: 2 }]);
  });

  it("reports a failed storage read instead of treating it as empty", async () => {
    const { storage, repository } = loadModules();
    jest.spyOn(storage, "getItem").mockRejectedValueOnce(new Error("storage unavailable"));

    await expect(repository.listAll()).rejects.toThrow("storage unavailable");
  });
});
