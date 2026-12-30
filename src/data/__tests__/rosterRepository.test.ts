import AsyncStorage from "@react-native-async-storage/async-storage";

import { rosterRepository, RosterUnreadableError } from "../rosterRepository";
import type { Member } from "../../types/models";

const STORAGE_KEY = "hourly.roster.v1";

const validMember: Member = { id: "0001", name: "Peter Schmidt", role: "admin" };

describe("rosterRepository", () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    await AsyncStorage.clear();
  });

  it("returns null when no roster was ever saved", async () => {
    await expect(rosterRepository.load()).resolves.toBeNull();
  });

  it("keeps an empty saved roster separate from a missing one", async () => {
    await rosterRepository.save([]);

    await expect(rosterRepository.load()).resolves.toEqual([]);
  });

  it("loads valid members and drops malformed rows", async () => {
    await AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        validMember,
        { id: "", name: "No id", role: "member" },
        { id: "0002", name: "Wrong role", role: "owner" },
        { id: "0003", name: "Extra field", role: "member", extra: true },
      ])
    );

    await expect(rosterRepository.load()).resolves.toEqual([validMember]);
  });

  it("saves the roster as JSON", async () => {
    await rosterRepository.save([validMember]);

    await expect(AsyncStorage.getItem(STORAGE_KEY)).resolves.toBe(JSON.stringify([validMember]));
  });

  it("backups bad JSON and rejects instead of looking empty", async () => {
    jest.spyOn(Date, "now").mockReturnValue(12345);
    await AsyncStorage.setItem(STORAGE_KEY, "{not json");

    await expect(rosterRepository.load()).rejects.toBeInstanceOf(RosterUnreadableError);
    await expect(AsyncStorage.getItem(`${STORAGE_KEY}.unreadable.12345`)).resolves.toBe(
      "{not json"
    );
    await expect(AsyncStorage.getItem(STORAGE_KEY)).resolves.toBeNull();
  });

  it("backups a saved value with the wrong shape and rejects", async () => {
    jest.spyOn(Date, "now").mockReturnValue(54321);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ members: [validMember] }));

    await expect(rosterRepository.load()).rejects.toBeInstanceOf(RosterUnreadableError);
    await expect(AsyncStorage.getItem(`${STORAGE_KEY}.unreadable.54321`)).resolves.toBe(
      JSON.stringify({ members: [validMember] })
    );
    await expect(AsyncStorage.getItem(STORAGE_KEY)).resolves.toBeNull();
  });

  it("leaves the unreadable value in place when the backup cannot be written", async () => {
    await AsyncStorage.setItem(STORAGE_KEY, "{not json");
    jest.spyOn(AsyncStorage, "setItem").mockRejectedValueOnce(new Error("disk full"));

    await expect(rosterRepository.load()).rejects.toThrow("disk full");
    await expect(AsyncStorage.getItem(STORAGE_KEY)).resolves.toBe("{not json");
  });
});
