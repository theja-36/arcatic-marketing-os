import { describe, expect, it } from "vitest";
import { addToContact, extractSiteProfile, robotsAllows, scanHtml } from "../src/index.js";

const HOME = `<!doctype html><html lang="en"><head>
<title>Annapurna Bakery &amp; Cafe</title>
<meta name="description" content="Fresh bread and filter coffee in Hyderabad since 1998.">
<meta name="theme-color" content="#b3541e">
<link rel="apple-touch-icon" href="/touch.png">
<style>body{font-family:"Lora",serif;color:#222} .btn{background:#b3541e}</style>
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[
 {"@type":"WebSite","name":"Site"},
 {"@type":"Bakery","name":"Annapurna Bakery","telephone":"+91 40 1234 5678","email":"mailto:hello@annapurna.in",
  "logo":{"@type":"ImageObject","url":"/img/mark.png"},
  "address":{"@type":"PostalAddress","streetAddress":"12 Lake Road","addressLocality":"Hyderabad","addressRegion":"Telangana","postalCode":"500001","addressCountry":"IN"}}]}</script>
</head><body>
<a href="/about-us">About</a> <a href='https://annapurna.in/menu'>Menu</a>
<a href="https://www.instagram.com/annapurnabakes/">Instagram</a>
<a href="https://www.facebook.com/sharer/sharer.php?u=x">Share</a>
<a href="https://wa.me/914012345678">WhatsApp</a>
<!-- <a href="https://youtube.com/@hidden">commented out</a> -->
</body></html>`;

const find = (path: string, html = HOME) => extractSiteProfile("https://annapurna.in/", [{ url: "https://annapurna.in/", type: "home", html }]).find((f) => f.path === path);

describe("business details a website states about itself", () => {
  it("reads the business type, place, contacts and description, each with its page", () => {
    expect(find("profile.businessType")?.value).toBe("Bakery");
    expect(find("profile.location")?.value).toBe("Hyderabad, Telangana, IN");
    expect(find("profile.contact")?.value).toEqual({
      email: "hello@annapurna.in", phone: "+91 40 1234 5678",
      address: "12 Lake Road, Hyderabad, Telangana, 500001, IN", website: "https://annapurna.in/",
    });
    expect(find("oneLiner")).toMatchObject({ value: "Fresh bread and filter coffee in Hyderabad since 1998.", from: "https://annapurna.in/", how: "page description" });
  });

  it("lists social channels from real profile links, not share buttons or commented-out markup", () => {
    expect(find("marketing.channels")?.value).toEqual(["instagram", "whatsapp"]);
  });

  it("takes the logo the business declares, then colours and fonts from the page styles", () => {
    expect(find("visual.logoUrl")?.value).toBe("https://annapurna.in/img/mark.png");
    expect(find("visual.colors")?.value).toEqual([{ hex: "#b3541e", role: "primary" }]);
    expect(find("visual.fonts")?.value).toEqual([{ family: "Lora", role: "heading" }]);
  });

  it("states nothing it did not find", () => {
    expect(extractSiteProfile("https://x.test/", [{ url: "https://x.test/", type: "home", html: "<html><body>Hi</body></html>" }])).toEqual([]);
  });

  it("cuts a long description at a word, within the one-line limit", () => {
    const v = find("oneLiner", `<meta property="og:description" content="${"word ".repeat(100)}">`)!.value as string;
    expect(v.length).toBeLessThanOrEqual(200);
    expect(v.endsWith("word…")).toBe(true);
  });

  it("ignores broken structured data", () => {
    expect(find("profile.businessType", `<script type="application/ld+json">{not json</script>`)).toBeUndefined();
  });

  it("collects links for choosing more pages", () => {
    expect(scanHtml(HOME, "https://annapurna.in/").links).toContain("https://annapurna.in/about-us");
  });

  it("stays fast on hostile markup", () => {
    const started = Date.now();
    for (const bad of ["<style>".repeat(60_000), "<img ".repeat(60_000), "<!--".repeat(60_000), `<a href="`.repeat(40_000), "<".repeat(300_000), `<style>${"rgb(".repeat(60_000)}</style>`]) {
      extractSiteProfile("https://x.test/", [{ url: "https://x.test/", type: "home", html: bad }]);
    }
    expect(Date.now() - started).toBeLessThan(4000);
  });
});

describe("adding found contact details to kept ones", () => {
  const found = { email: "hello@bakery.example", phone: "+91 40 5550 0100", website: "https://bakery.example/" };

  it("adds what is missing and keeps what was typed", () => {
    expect(addToContact({ website: "https://Bakery.example" }, found))
      .toEqual({ website: "https://Bakery.example", email: "hello@bakery.example", phone: "+91 40 5550 0100" });
  });

  it("changes nothing when everything is already there", () => {
    const current = { ...found, address: "12 Lake Road" };
    expect(JSON.stringify(addToContact(current, found))).toBe(JSON.stringify(current));
  });

  it("refuses to choose when the two disagree", () => {
    expect(addToContact({ email: "owner@bakery.example" }, found)).toBeUndefined();
  });
});

describe("robots.txt", () => {
  const txt = ["User-agent: *", "Disallow: /private", "Allow: /private/open", "Disallow: /*.pdf$", "", "User-agent: OtherBot", "Disallow: /"].join("\n");
  it("follows the longest matching rule for everyone", () => {
    expect(robotsAllows(txt, "/")).toBe(true);
    expect(robotsAllows(txt, "/private/x")).toBe(false);
    expect(robotsAllows(txt, "/private/open/page")).toBe(true);
    expect(robotsAllows(txt, "/files/a.pdf")).toBe(false);
    expect(robotsAllows(txt, "/files/a.pdf?x=1")).toBe(true);
  });
  it("prefers the group that names us", () => {
    expect(robotsAllows("User-agent: *\nAllow: /\n\nUser-agent: ArcaticBot\nDisallow: /", "/about")).toBe(false);
    expect(robotsAllows("User-agent: *\nDisallow: /\n\nUser-agent: arcaticbot\nDisallow:", "/about")).toBe(true);
  });
  it("allows everything when there are no rules", () => {
    expect(robotsAllows("", "/anything")).toBe(true);
  });
});
