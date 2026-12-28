import type { IncomingHttpHeaders } from "node:http";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

function parseHost(value: string): URL | null {
  try {
    return new URL(`http://${value}`);
  } catch {
    return null;
  }
}

/**
 * Accepts a request only if it targets a known host name and comes from a page of this server.
 * The host check stops DNS rebinding. The origin check stops other websites, because browsers
 * let any page open a WebSocket to localhost.
 */
export function isTrustedRequest(
  headers: IncomingHttpHeaders,
  extraHosts: readonly string[] = []
): boolean {
  const host = headers.host ? parseHost(headers.host) : null;
  if (!host) return false;
  if (!LOOPBACK_HOSTS.has(host.hostname) && !extraHosts.includes(host.hostname)) {
    return false;
  }

  // Scripts and native clients send no Origin header, but browsers do for WebSockets and uploads.
  if (headers.origin === undefined) return true;
  try {
    return new URL(headers.origin).host === host.host;
  } catch {
    return false;
  }
}

/** Splits the comma-separated ALLOWED_HOSTS value into host names. */
export function parseAllowedHosts(value: string | undefined): string[] {
  return (value || "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}
