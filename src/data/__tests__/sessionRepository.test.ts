import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import type { AuthSession, PendingWait } from "../../context/AuthContext";
import { sessionRepository, type StoredAuth } from "../sessionRepository";

const STORAGE_KEY = "hourly.session.v1";

const organization = { id: 1, name: "Hourly", slogan: "Serving together" };

const session: AuthSession = {
  userId: "0001",
  displayName: "Peter Schmidt",
  role: "admin",
  host: "pantry.example",
  organization,
  deviceLabel: "iPhone",
};

const pending: PendingWait = {
  requestId: "req-1",
  organization,
  host: "pantry.example",
  userId: "0901",
  displayName: "Maya Chen",
  role: "member",
  deviceLabel: "Pixel",
  expiresAt: 4102444800000,
};

const stored: StoredAuth = { host: "pantry.example", session, pending: null };

const secureGet = SecureStore.getItemAsync as jest.MockedFunction<
  typeof SecureStore.getItemAsync
>;
const secureSet = SecureStore.setItemAsync as jest.MockedFunction<
  typeof SecureStore.setItemAsync
>;

function setPlatform(os: typeof Platform.OS) {
  Object.defineProperty(Platform, "OS", { configurable: true, value: os });
}

describe("sessionRepository", () => {
  const secureStore = new Map<string, string>();

  beforeEach(async () => {
    jest.restoreAllMocks();
    setPlatform("ios");
    secureStore.clear();
    await AsyncStorage.clear();
    secureGet.mockReset().mockImplementation(async (key) => secureStore.get(key) ?? null);
    secureSet
      .mockReset()
      .mockImplementation(async (key, value) => {
        secureStore.set(key, value);
      });
  });

  it("saves the session in secure storage on native, not AsyncStorage", async () => {
    await sessionRepository.save(stored);

    expect(secureSet).toHaveBeenCalledWith(STORAGE_KEY, JSON.stringify(stored), {
      keychainAccessible: "WHEN_UNLOCKED_THIS_DEVICE_ONLY",
    });
    expect(secureStore.get(STORAGE_KEY)).toBe(JSON.stringify(stored));
    await expect(AsyncStorage.getItem(STORAGE_KEY)).resolves.toBeNull();
  });

  it("loads a valid native session and pending request", async () => {
    const withPending = { ...stored, pending };
    secureStore.set(STORAGE_KEY, JSON.stringify(withPending));

    await expect(sessionRepository.load()).resolves.toEqual(withPending);
  });

  it("moves an older AsyncStorage session into secure storage", async () => {
    const raw = JSON.stringify(stored);
    await AsyncStorage.setItem(STORAGE_KEY, raw);

    await expect(sessionRepository.load()).resolves.toEqual(stored);
    expect(secureStore.get(STORAGE_KEY)).toBe(raw);
    await expect(AsyncStorage.getItem(STORAGE_KEY)).resolves.toBeNull();
  });

  it("keeps the plaintext copy when the secure migration write fails", async () => {
    const raw = JSON.stringify(stored);
    await AsyncStorage.setItem(STORAGE_KEY, raw);
    secureSet.mockRejectedValueOnce(new Error("secure storage locked"));

    await expect(sessionRepository.load()).rejects.toThrow("secure storage locked");
    await expect(AsyncStorage.getItem(STORAGE_KEY)).resolves.toBe(raw);
  });

  it("uses the documented AsyncStorage fallback on web only", async () => {
    setPlatform("web");

    await sessionRepository.save(stored);

    expect(secureSet).not.toHaveBeenCalled();
    await expect(AsyncStorage.getItem(STORAGE_KEY)).resolves.toBe(JSON.stringify(stored));
    await expect(sessionRepository.load()).resolves.toEqual(stored);
  });

  it("returns null for unreadable stored JSON", async () => {
    secureStore.set(STORAGE_KEY, "{not json");

    await expect(sessionRepository.load()).resolves.toBeNull();
  });

  it("drops invalid session and pending fields but keeps the host", async () => {
    secureStore.set(
      STORAGE_KEY,
      JSON.stringify({
        host: "pantry.example",
        session: { ...session, role: "owner" },
        pending: { ...pending, expiresAt: Number.NaN },
      })
    );

    await expect(sessionRepository.load()).resolves.toEqual({
      host: "pantry.example",
      session: null,
      pending: null,
    });
  });

  it("serializes writes so sign-out cannot land before sign-in", async () => {
    await sessionRepository.save(stored);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    secureSet.mockImplementationOnce(async (key, value) => {
      await gate;
      secureStore.set(key, value);
    });

    const signIn = sessionRepository.save({ ...stored, host: "first.example" });
    const signOut = sessionRepository.save({ host: "second.example", session: null, pending: null });

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(secureSet).toHaveBeenCalledTimes(2);
    release();
    await Promise.all([signIn, signOut]);
    expect(secureSet).toHaveBeenCalledTimes(3);

    expect(JSON.parse(secureStore.get(STORAGE_KEY) ?? "{}")).toEqual({
      host: "second.example",
      session: null,
      pending: null,
    });
  });

  it("reports secure storage read failures", async () => {
    secureGet.mockRejectedValueOnce(new Error("keychain unavailable"));

    await expect(sessionRepository.load()).rejects.toThrow("keychain unavailable");
  });
});
