import AsyncStorage from "@react-native-async-storage/async-storage";

import { randomCode } from "../../domain/randomCode";
import { roomCodeRepository } from "../roomCodeRepository";

jest.mock("../../domain/randomCode", () => ({ randomCode: jest.fn() }));

const nextCode = randomCode as jest.MockedFunction<typeof randomCode>;

describe("roomCodeRepository", () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    await AsyncStorage.clear();
    nextCode.mockReset().mockResolvedValue("ABCDEFGHJKM2");
  });

  it("issues one live room for a host and finds it with a forgiving code", async () => {
    jest.spyOn(Date, "now").mockReturnValue(1_000_000);

    const room = await roomCodeRepository.issue({
      host: "pantry.example",
      minutes: 30,
      places: 5,
    });

    expect(room).toEqual({
      code: "ABCDEFGHJKM2",
      host: "pantry.example",
      places: 5,
      expiresAt: 2_800_000,
    });
    await expect(roomCodeRepository.read("pantry.example")).resolves.toEqual(room);
    await expect(
      roomCodeRepository.find("abcd-efgh-jkm2", "pantry.example")
    ).resolves.toEqual(room);
    await expect(roomCodeRepository.read("other.example")).resolves.toBeNull();
  });

  it("closes a room for its host only", async () => {
    nextCode
      .mockResolvedValueOnce("ABCDEFGHJKM2")
      .mockResolvedValueOnce("ABCDEFGHJKNP");
    await roomCodeRepository.issue({ host: "one.example", minutes: 30, places: 5 });
    await roomCodeRepository.issue({ host: "two.example", minutes: 30, places: 5 });

    await roomCodeRepository.close("one.example");

    await expect(roomCodeRepository.read("one.example")).resolves.toBeNull();
    await expect(roomCodeRepository.read("two.example")).resolves.not.toBeNull();
  });

  it("never returns an expired room", async () => {
    const now = jest.spyOn(Date, "now").mockReturnValue(1_000_000);
    await roomCodeRepository.issue({ host: "pantry.example", minutes: 30, places: 5 });

    now.mockReturnValue(2_800_000);

    await expect(roomCodeRepository.read("pantry.example")).resolves.toBeNull();
  });
});
