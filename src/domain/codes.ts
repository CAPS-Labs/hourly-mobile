/**
 * Reading the codes a person types or scans. The rules live in C2.1 and C9.2 of
 * CLIENT_REQS.md: twelve characters accepted forgivingly, and the payload
 * prefix — not a request — decides which door a scan belongs to.
 */

export type CodePayloadKind = "enroll" | "join" | "signIn";

export type CodePayload = {
  kind: CodePayloadKind;
  code: string;
  /** Host carried by the QR, when the artifact included one. */
  host?: string;
};

const PAYLOAD_PREFIXES: Record<string, CodePayloadKind> = {
  "hourly-enroll:1": "enroll",
  "hourly-join:1": "join",
  "hourly-signin:1": "signIn",
};

const LOCAL_HOSTS = /^(localhost|127\.0\.0\.1)(:\d+)?$/;

function decode(value: string) {
  try {
    return decodeURIComponent(value.replace(/\+/g, " "));
  } catch {
    return value;
  }
}

/** Reads the host and code out of a scanned QR payload, or null if it is not one. */
export function parseCodePayload(raw: string): CodePayload | null {
  const trimmed = raw.trim();
  const separator = trimmed.indexOf("?");
  const scheme = (separator === -1 ? trimmed : trimmed.slice(0, separator)).toLowerCase();
  const kind = PAYLOAD_PREFIXES[scheme];

  if (!kind) {
    return null;
  }

  const query = separator === -1 ? "" : trimmed.slice(separator + 1);
  const params = new Map<string, string>();

  query.split("&").forEach((pair) => {
    const equals = pair.indexOf("=");

    if (equals === -1) {
      return;
    }

    const key = decode(pair.slice(0, equals));
    const value = decode(pair.slice(equals + 1));

    if (key) {
      params.set(key, value);
    }
  });

  const code = params.get("code") ?? "";

  if (!code.trim()) {
    return null;
  }

  return { kind, code, host: params.get("host") };
}

/**
 * The QR an administrator or a volunteer draws for an enrollment grant (C3.2):
 * the host the phone must confirm, and the twelve characters it redeems.
 */
export function buildEnrollPayload(code: string, host: string): string {
  return `hourly-enroll:1?host=${encodeURIComponent(host)}&code=${encodeURIComponent(normalizeCode(code))}`;
}

/**
 * Twelve characters, forgivingly: case does not matter, I/L read as 1, O as 0,
 * U as V, and hyphens and spaces are ignored (C2.1).
 */
export function normalizeCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/[IL]/g, "1")
    .replace(/O/g, "0")
    .replace(/U/g, "V");
}

/** Groups a normalized code for reading aloud, four characters at a time. */
export function formatCode(raw: string): string {
  return normalizeCode(raw).replace(/(.{4})(?=.)/g, "$1-");
}

export type HostCheck = { host: string } | { error: string };

/**
 * Trims a typed server address down to a bare host and refuses what the app
 * cannot connect to: HTTPS only, with localhost for development (C1.4).
 */
export function normalizeHostInput(raw: string): HostCheck {
  const trimmed = raw.trim().toLowerCase();

  if (!trimmed) {
    return { error: "Enter the address of your organization's server." };
  }

  const hadPlainHttp = trimmed.startsWith("http://");
  const withoutScheme = trimmed.replace(/^https?:\/\//, "");
  const host = withoutScheme.split("/")[0].split("?")[0];

  if (!host) {
    return { error: "Enter the address of your organization's server." };
  }

  if (hadPlainHttp && !LOCAL_HOSTS.test(host)) {
    return { error: "Hourly only connects over HTTPS. Check the address with your administrator." };
  }

  if (!/^[a-z0-9.-]+(:\d+)?$/.test(host) || (!host.includes(".") && !LOCAL_HOSTS.test(host))) {
    return { error: "That doesn't look like a server address. It usually looks like pantry.example." };
  }

  return { host };
}
