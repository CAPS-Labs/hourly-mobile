import AsyncStorage from "@react-native-async-storage/async-storage";

import { registrationRequestRepository } from "../registrationRequestRepository";

describe("registrationRequestRepository", () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    await AsyncStorage.clear();
  });

  it("creates a waiting request and lists it by host", async () => {
    const request = await registrationRequestRepository.create({
      host: "pantry.example",
      userId: "u9",
      displayName: "New Person",
      deviceLabel: "iPhone",
      expiresAt: Date.now() + 60_000,
    });

    expect(request).toMatchObject({ status: "waiting", host: "pantry.example" });
    const waiting = await registrationRequestRepository.listWaiting("pantry.example");
    expect(waiting.some((row) => row.id === request.id)).toBe(true);
    expect(waiting).toEqual(
      [...waiting].sort((left, right) => left.requestedAt - right.requestedAt)
    );
    await expect(registrationRequestRepository.listWaiting("other.example")).resolves.toEqual([]);
  });

  it("decides a waiting request once and returns it from get", async () => {
    const request = await registrationRequestRepository.create({
      host: "pantry.example",
      userId: "u9",
      displayName: "New Person",
      deviceLabel: "iPhone",
      expiresAt: Date.now() + 60_000,
    });

    await expect(
      registrationRequestRepository.decide(request.id, "approved")
    ).resolves.toMatchObject({ id: request.id, status: "approved" });
    await expect(
      registrationRequestRepository.decide(request.id, "denied")
    ).resolves.toBeNull();
    await expect(registrationRequestRepository.get(request.id)).resolves.toMatchObject({
      status: "approved",
    });
    const waiting = await registrationRequestRepository.listWaiting("pantry.example");
    expect(waiting.some((row) => row.id === request.id)).toBe(false);
  });

  it("ignores an unreadable request store instead of throwing", async () => {
    await AsyncStorage.setItem("hourly.registrationRequests.v1", "{bad");

    await expect(registrationRequestRepository.get("missing")).resolves.toBeNull();
  });
});
