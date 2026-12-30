import {
  buildEnrollPayload,
  formatCode,
  normalizeCode,
  normalizeHostInput,
  parseCodePayload,
} from "../codes";

describe("code helpers", () => {
  it("normalizes and formats codes for reading aloud", () => {
    expect(normalizeCode("il1-o0u")).toBe("11100V");
    expect(formatCode("garden team 27")).toBe("GARD-ENTE-AM27");
  });

  it("parses the three QR payload kinds and rejects unknown payloads", () => {
    expect(parseCodePayload("hourly-enroll:1?host=pantry.example&code=ABCD")).toEqual({
      kind: "enroll",
      code: "ABCD",
      host: "pantry.example",
    });
    expect(parseCodePayload("HOURLY-JOIN:1?code=ABCD+EFGH")).toEqual({
      kind: "join",
      code: "ABCD EFGH",
      host: undefined,
    });
    expect(parseCodePayload("hourly-signin:1?code=ABCD")).toEqual({
      kind: "signIn",
      code: "ABCD",
      host: undefined,
    });
    expect(parseCodePayload("hourly-other:1?code=ABCD")).toBeNull();
    expect(parseCodePayload("hourly-enroll:1?host=pantry.example")).toBeNull();
    expect(parseCodePayload("plain text")).toBeNull();
  });

  it("builds an enrollment payload with a normalized code", () => {
    expect(buildEnrollPayload("garden-team-27", "pantry.example")).toBe(
      "hourly-enroll:1?host=pantry.example&code=GARDENTEAM27"
    );
  });

  it("normalizes HTTPS hosts and allows local development hosts", () => {
    expect(normalizeHostInput(" HTTPS://Pantry.Example/path?x ")).toEqual({
      host: "pantry.example",
    });
    expect(normalizeHostInput("http://localhost:8080")).toEqual({
      host: "localhost:8080",
    });
    expect(normalizeHostInput("http://pantry.example")).toMatchObject({ error: expect.any(String) });
    expect(normalizeHostInput("not a host")).toMatchObject({ error: expect.any(String) });
    expect(normalizeHostInput("")).toMatchObject({ error: expect.any(String) });
  });
});
