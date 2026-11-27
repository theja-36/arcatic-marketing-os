/** robots.txt (RFC 9309), plus the common Crawl-delay line. */
export const ROBOTS_AGENT = "arcaticbot";

interface Group { agents: string[]; rules: Array<{ allow: boolean; pattern: string }>; crawlDelay?: number }

/** The group naming us, else "*". Several groups for the same name are read as one. */
function ourRules(robotsTxt: string, agent: string): { rules: Group["rules"]; crawlDelay: number } {
  const groups: Group[] = [];
  let open = false;
  for (const line of robotsTxt.slice(0, 100_000).split(/\r?\n/)) {
    const m = /^\s*([A-Za-z-]+)\s*:\s*([^#]*)/.exec(line);
    if (!m) continue;
    const key = m[1]!.toLowerCase(), value = m[2]!.trim();
    if (key === "user-agent") {
      if (!open) groups.push({ agents: [], rules: [] });
      groups.at(-1)!.agents.push(value.toLowerCase());
      open = true;
    } else if (key === "allow" || key === "disallow") {
      open = false;
      const group = groups.at(-1);
      if (group && value && group.rules.length < 500) group.rules.push({ allow: key === "allow", pattern: value.slice(0, 200) });
    } else if (key === "crawl-delay") {
      open = false;
      const group = groups.at(-1);
      const seconds = Number(value);
      if (group && Number.isFinite(seconds) && seconds > 0) group.crawlDelay = seconds;
    }
  }
  const named = groups.filter((g) => g.agents.includes(agent.toLowerCase()));
  const mine = named.length ? named : groups.filter((g) => g.agents.includes("*"));
  return { rules: mine.flatMap((g) => g.rules), crawlDelay: Math.max(0, ...mine.map((g) => g.crawlDelay ?? 0)) };
}

/** `*` and a final `$`, matched with two pointers so a hostile pattern can't backtrack for long. */
function pathMatches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith("$");
  const p = anchored ? pattern.slice(0, -1) : `${pattern}*`;
  let i = 0, j = 0, star = -1, mark = 0;
  while (j < path.length) {
    if (p[i] === "*") { star = i++; mark = j; }
    else if (p[i] === path[j]) { i++; j++; }
    else if (star >= 0) { i = star + 1; j = ++mark; }
    else return false;
  }
  while (p[i] === "*") i++;
  return i === p.length;
}

/** The longest matching rule wins, Allow on a tie. */
export function robotsAllows(robotsTxt: string, path: string, agent = ROBOTS_AGENT): boolean {
  const hit = ourRules(robotsTxt, agent).rules.filter((r) => pathMatches(r.pattern, path))
    .sort((a, b) => b.pattern.length - a.pattern.length || Number(b.allow) - Number(a.allow))[0];
  return hit?.allow ?? true;
}

/** Seconds the site asks readers to leave between requests; 0 when it says nothing. */
export const robotsCrawlDelay = (robotsTxt: string, agent = ROBOTS_AGENT) => ourRules(robotsTxt, agent).crawlDelay;

/**
 * Our Disallow rules as path patterns, for a crawler that matches robots.txt under its own name.
 * Allow exceptions are not carried over, so this only ever reads less.
 */
export function robotsExcludePaths(robotsTxt: string, agent = ROBOTS_AGENT): string[] {
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return ourRules(robotsTxt, agent).rules.filter((r) => !r.allow).slice(0, 100).map(({ pattern }) => {
    const anchored = pattern.endsWith("$");
    return `^${(anchored ? pattern.slice(0, -1) : pattern).split(/\*+/).map(escape).join(".*")}${anchored ? "$" : ""}`;
  });
}
