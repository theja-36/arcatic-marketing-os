import { describe, expect, it } from "vitest";
import { docFrom, landingSlug, landingSnapshot, pageLink, renderLandingPage, shownDoc } from "../src/index.js";

const doc = docFrom([
  ["title", "Monsoon tea | Lantern"], ["meta_description", "Tea blended every Monday."], ["headline", "Monsoon Masala is back"], ["subhead", "Blended by hand."], ["cta", "Visit us"],
  ["heading", "What you get"], ["paragraph", "**Fresh** tins, *every* Monday. [Our shop](https://example.com/a?b=1&c=2)"], ["list_item", "Ginger"], ["list_item", "Cardamom"],
  ["heading", "Questions"], ["subhead", "Can I return it?"], ["paragraph", "Unopened tins, within seven days."], ["cta", "Order now"],
]);
const snap = (over: Partial<Parameters<typeof landingSnapshot>[0]> = {}) => landingSnapshot({ doc, fallbackTitle: "Draft", language: "en", brandName: "Lantern", accent: "#B45309", ctaUrl: "https://example.com/order", indexable: false, images: [{ id: "a1", alt: "A tin" }], ...over });

describe("landing page", () => {
  it("shows the page's words and keeps search-only text off it", () => {
    const html = renderLandingPage(snap(), (n) => `/p/x/img/${n}`);
    expect(html).toContain("<title>Monsoon tea | Lantern</title>");
    expect(html).toContain('<meta name="description" content="Tea blended every Monday.">');
    expect(html.split("<body>")[1]).not.toContain("Tea blended every Monday.");
    expect(html).toContain("<h1>Monsoon Masala is back</h1>");
    expect(html).toContain('<p class="lead">Blended by hand.</p>\n<img src="/p/x/img/0" alt="A tin">');
    expect(html).toContain("<h3>Can I return it?</h3>");
    expect(html).toContain("<ul><li>Ginger</li><li>Cardamom</li></ul>");
    expect(html).toContain('<strong>Fresh</strong> tins, <em>every</em> Monday. <a href="https://example.com/a?b=1&amp;c=2" rel="noopener noreferrer nofollow">Our shop</a>');
    expect(html).toContain('<a class="button" href="https://example.com/order" rel="noopener noreferrer">Order now</a>');
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(renderLandingPage(snap({ indexable: true }), String)).not.toContain("noindex");
  });

  it("escapes everything a person or model wrote", () => {
    const nasty = '<script>alert(1)</script>" onload="x';
    const html = renderLandingPage(snap({
      doc: docFrom([["title", nasty], ["headline", nasty], ["paragraph", `${nasty} [x](javascript:alert(1)) [y](https://e.com/"onmouseover=1)`], ["list_item", nasty], ["cta", nasty]]),
      brandName: nasty, accent: "red;}body{display:none", ctaUrl: 'https://e.com/"><b', language: 'en"><x', images: [{ id: "a1", alt: nasty }],
    }), () => '/p/x/img/0"><x');
    expect(html).not.toContain("<script");
    expect(html).not.toContain('" onload="');
    expect(html).not.toContain('href="javascript:');
    expect(html).not.toContain('"><b');
    expect(html).not.toContain('"><x');
    expect(html).not.toContain("display:none");   // an unusable colour is dropped, not written into the style
  });

  it("accepts only addresses a button can safely open", () => {
    for (const ok of ["https://example.com/shop", "mailto:hello@example.com", "tel:+919876543210"]) expect(pageLink(ok)).toBeTruthy();
    for (const no of ["javascript:alert(1)", "data:text/html,x", "http://example.com", "https://user:pass@example.com", "//example.com", "https://localhost", "https://e.com/a b", "", "mailto:nobody"]) expect(pageLink(no)).toBeNull();
  });

  it("makes an address from the title, and still works without Latin letters", () => {
    expect(landingSlug("Monsoon Tea — 2026!", "a1b2c3d4e5")).toBe("monsoon-tea-2026-a1b2c3d4e5");
    expect(landingSlug("వర్షాకాలం", "a1b2c3d4e5")).toBe("page-a1b2c3d4e5");
    expect(landingSlug("x".repeat(200), "a1b2c3d4e5").length).toBeLessThanOrEqual(89);
  });

  it("leaves search-only blocks out of the words that are checked", () => {
    expect(shownDoc(doc).blocks.map((b) => b.kind)).not.toContain("title");
    expect(shownDoc(doc).blocks.map((b) => b.kind)).not.toContain("meta_description");
  });
});
