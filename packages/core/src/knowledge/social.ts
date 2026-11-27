/** Past posts from a connected account, as reference text. */

/** Largest text one import keeps; the credit reservation is based on it. */
export const SOCIAL_IMPORT_MAX_CHARS = 20_000;

export interface ImportableAccount { brand_id: string | null; display_name: string | null; transport: string | null; status: string; enabled: boolean }

/** Why an account's posts can't be imported into a brand, or null if they can. */
export function accountImportBlock(account: ImportableAccount | null, brandId: string): string | null {
  if (!account) return "Account not found: it is no longer connected to this workspace.";
  const name = account.display_name ?? "That account";
  if (account.brand_id && account.brand_id !== brandId) return `${name} belongs to another brand.`;
  if (account.transport !== "postiz") return "Posts can only be imported from accounts connected through the publishing service.";
  if (account.status === "disconnected") return `Reconnect ${name} in Settings → Channels first.`;
  if (!account.enabled) return `${name} is switched off in Settings → Channels.`;
  return null;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const plain = (html: string) =>
  html
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? m;
      const n = e[1]!.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return n <= 0x10ffff ? String.fromCodePoint(n) : m;
    })
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** Newest first, whole posts only (a single oversized post is cut). */
export function postsToReference(
  posts: Array<{ content: string; publishDate: string; releaseURL: string | null }>,
  maxChars = SOCIAL_IMPORT_MAX_CHARS,
): { body: string; posts: number } {
  const blocks = [...posts]
    .sort((a, b) => b.publishDate.localeCompare(a.publishDate))
    .flatMap((p) => {
      const text = plain(p.content);
      if (!text) return [];
      const link = p.releaseURL && /^https?:\/\//i.test(p.releaseURL) ? ` (${p.releaseURL})` : "";
      return [`Posted ${p.publishDate.slice(0, 10)}${link}\n${text}`];
    });
  let body = "";
  let kept = 0;
  for (const block of blocks) {
    const next = body ? `${body}\n\n${block}` : block;
    if (next.length > maxChars) {
      if (!body) return { body: block.slice(0, maxChars), posts: 1 };
      break;
    }
    body = next;
    kept++;
  }
  return { body, posts: kept };
}
