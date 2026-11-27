import { AppError } from "./errors.js";

/**
 * SSRF guard for user-supplied URLs (image imports, crawl seeds, webhook targets).
 * `resolve` is injected so this stays runtime-agnostic; servers pass a node:dns lookup.
 * Re-run on every redirect hop.
 */
export type Resolver = (hostname: string) => Promise<string[]>;

export interface UrlSafetyOptions {
  resolve: Resolver;
  allowedSchemes?: readonly string[];
  allowedPorts?: readonly number[];
}

export async function assertSafeUrl(raw: string, opts: UrlSafetyOptions): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new AppError("validation_failed", "Not a valid URL.");
  }
  const schemes = opts.allowedSchemes ?? ["https:", "http:"];
  if (!schemes.includes(url.protocol)) throw new AppError("validation_failed", `Scheme ${url.protocol} is not allowed.`);
  if (url.username || url.password) throw new AppError("validation_failed", "Credentials in URLs are not allowed.");
  const port = url.port ? Number(url.port) : url.protocol === "https:" ? 443 : 80;
  if (!(opts.allowedPorts ?? [80, 443]).includes(port)) throw new AppError("validation_failed", `Port ${port} is not allowed.`);

  // "name." is the same host as "name": strip the root dot before the name checks
  const host = url.hostname.replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  if (/^(localhost|.*\.localhost|.*\.local|.*\.internal|.*\.home\.arpa)$/i.test(host)) {
    throw new AppError("validation_failed", "Internal hostnames are not allowed.");
  }
  const addresses = isIpLiteral(host) ? [host] : await opts.resolve(host).catch((cause: unknown) => {
    // an unknown name or a DNS hiccup: say so, and let jobs retry as before
    throw new AppError("validation_failed", "That address couldn't be found. Check the spelling, or try again.", { retryable: true, cause });
  });
  if (addresses.length === 0) throw new AppError("validation_failed", "Hostname did not resolve.");
  for (const a of addresses) {
    if (isPrivateAddress(a)) throw new AppError("validation_failed", "URL resolves to a private or reserved address.");
  }
  return url;
}

const isIpLiteral = (h: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(":");

/** Eight 16-bit groups of an IPv6 address (accepts "::" and a trailing dotted IPv4), or null if it isn't one. */
function ipv6Groups(addr: string): number[] | null {
  let a = addr.split("%")[0]!;
  const v4 = a.match(/^(.*:)(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const [b1, b2, b3, b4] = v4.slice(2).map(Number) as [number, number, number, number];
    if ([b1, b2, b3, b4].some((n) => n > 255)) return null;
    a = `${v4[1]}${((b1 << 8) | b2).toString(16)}:${((b3 << 8) | b4).toString(16)}`;
  }
  const halves = a.split("::");
  if (halves.length > 2) return null;
  const part = (s: string) => (s ? s.split(":") : []);
  const head = part(halves[0]!), tail = halves.length === 2 ? part(halves[1]!) : [];
  const fill = 8 - head.length - tail.length;
  if (halves.length === 2 ? fill < 1 : fill !== 0) return null;
  const all = [...head, ...Array<string>(halves.length === 2 ? fill : 0).fill("0"), ...tail];
  return all.every((g) => /^[0-9a-f]{1,4}$/.test(g)) ? all.map((g) => parseInt(g, 16)) : null;
}

/**
 * IPv6 is allow-listed, not block-listed: only global unicast (2000::/3) can be public, minus the
 * ranges inside it that tunnel to IPv4 or are reserved. This refuses loopback, link-local, ULA,
 * site-local, multicast, IPv4-mapped/compatible and NAT64 forms whatever way they are written.
 */
function isPrivateIpv6(addr: string): boolean {
  const g = ipv6Groups(addr);
  if (!g) return true;
  const [a, b] = g as [number, number];
  if ((a & 0xe000) !== 0x2000) return true;
  if (a === 0x2002) return true;                       // 6to4: embeds an IPv4 address
  if (a === 0x2001 && (b === 0x0000 || b === 0x0db8)) return true;  // Teredo, documentation
  if (a === 0x3fff && (b & 0xf000) === 0) return true;  // documentation (3fff::/20)
  return false;
}

export function isPrivateAddress(addr: string): boolean {
  const a = addr.toLowerCase();
  if (a.includes(":")) return isPrivateIpv6(a);
  const p = a.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [x, y, z] = p as [number, number, number, number];
  return (
    x === 0 || x === 10 || x === 127 ||
    (x === 100 && y >= 64 && y <= 127) ||   // CGNAT
    (x === 169 && y === 254) ||             // link-local / cloud metadata
    (x === 172 && y >= 16 && y <= 31) ||
    (x === 192 && y === 168) ||
    (x === 192 && y === 0) ||
    (x === 198 && (y === 18 || y === 19)) ||
    (x === 198 && y === 51 && z === 100) || (x === 203 && y === 0 && z === 113) ||   // documentation
    x >= 224                                 // multicast + reserved
  );
}
