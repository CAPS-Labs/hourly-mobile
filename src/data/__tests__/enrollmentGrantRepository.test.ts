import AsyncStorage from "@react-native-async-storage/async-storage";

import { randomCode } from "../../domain/randomCode";
import {
  ENROLLMENT_GRANT_MINUTES,
  enrollmentGrantRepository,
} from "../enrollmentGrantRepository";

jest.mock("../../domain/randomCode", () => ({ randomCode: jest.fn() }));

const nextCode = randomCode as jest.MockedFunction<typeof randomCode>;

describe("enrollmentGrantRepository", () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    await AsyncStorage.clear();
    nextCode.mockReset().mockResolvedValue("ABCDEFGHJKM2");
  });

  it("issues a grant and redeems it only once for the same host", async () => {
    jest.spyOn(Date, "now").mockReturnValue(1_000_000);

    const grant = await enrollmentGrantRepository.issue({
      userId: "u1",
      displayName: "Peter Schmidt",
      role: "admin",
      host: "pantry.example",
    });

    expect(grant).toMatchObject({
      code: "ABCDEFGHJKM2",
      expiresAt: 1_000_000 + ENROLLMENT_GRANT_MINUTES * 60_000,
    });
    await expect(
      enrollmentGrantRepository.redeem("abcd-efgh-jkm2", "other.example")
    ).resolves.toBeNull();
    await expect(
      enrollmentGrantRepository.redeem("abcd-efgh-jkm2", "pantry.example")
    ).resolves.toEqual(grant);
    await expect(
      enrollmentGrantRepository.redeem("ABCDEFGHJKM2", "pantry.example")
    ).resolves.toBeNull();
  });

  it("revokes every live grant for one member", async () => {
    nextCode.mockResolvedValueOnce("ABCDEFGHJKM2").mockResolvedValueOnce("ABCDEFGHJKNP");
    await enrollmentGrantRepository.issue({
      userId: "u1",
      displayName: "Peter Schmidt",
      role: "admin",
      host: "pantry.example",
    });
    await enrollmentGrantRepository.issue({
      userId: "u2",
      displayName: "Maya Chen",
      role: "member",
      host: "pantry.example",
    });

    await enrollmentGrantRepository.revokeForUser("u1");

    await expect(
      enrollmentGrantRepository.redeem("ABCDEFGHJKM2", "pantry.example")
    ).resolves.toBeNull();
    await expect(
      enrollmentGrantRepository.redeem("ABCDEFGHJKNP", "pantry.example")
    ).resolves.not.toBeNull();
  });

  it("refuses an expired grant", async () => {
    const now = jest.spyOn(Date, "now").mockReturnValue(1_000_000);
    await enrollmentGrantRepository.issue({
      userId: "u1",
      displayName: "Peter Schmidt",
      role: "admin",
      host: "pantry.example",
    });

    now.mockReturnValue(1_000_000 + ENROLLMENT_GRANT_MINUTES * 60_000);

    await expect(
      enrollmentGrantRepository.redeem("ABCDEFGHJKM2", "pantry.example")
    ).resolves.toBeNull();
  });
});
