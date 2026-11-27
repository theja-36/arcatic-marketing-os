import { describe, expect, it } from "vitest";
import { docToHtml, emailParts, parseInline, postText, serializeInline, stripMarks, validateDoc, withoutMarks, type ContentDoc, type Run } from "../src/index.js";

const doc = (...blocks: Array<[ContentDoc["blocks"][number]["kind"], string]>): ContentDoc => ({ format: 1, blocks: blocks.map(([kind, text], i) => ({ id: `b${i + 1}`, kind, text, origin: "human" })) });

describe("bold, italic and links inside a block", () => {
  it("reads them", () => {
    expect(parseInline("Buy **fresh** *bread* [here](https://bakery.example/a)")).toEqual([
      { text: "Buy " }, { text: "fresh", bold: true }, { text: " " }, { text: "bread", italic: true }, { text: " " }, { text: "here", href: "https://bakery.example/a" },
    ]);
    expect(parseInline("***both***")).toEqual([{ text: "both", bold: true, italic: true }]);
    expect(parseInline("**see [this](https://a.example) now**").map((r) => r.bold)).toEqual([true, true, true]);
  });

  it("reads Telugu with a suffix joined to the formatted word", () => {
    expect(parseInline("**హైదరాబాద్**లో తాజా *రొట్టెలు*")).toEqual([
      { text: "హైదరాబాద్", bold: true }, { text: "లో తాజా " }, { text: "రొట్టెలు", italic: true },
    ]);
  });

  it("leaves lone asterisks, sums and footnote marks alone", () => {
    for (const s of ["Price* and shipping*", "*Terms apply", "2*3*4", "a * b * c", "* not a list", "**", "5 stars *****", "first *line\nsecond* line", "https://a.example/*x*"]) {
      expect(stripMarks(s), s).toBe(s);
    }
  });

  it("writes what it reads", () => {
    for (const s of ["plain text", "**a** and *b*", "***both***", "**bold *and italic* inside**", "*italic **and bold** inside*", "**see [this](https://a.example) now**", "[**bold** label](https://a.example)",
      "one\n\ntwo **three**\nfour", "**a***b*", "*a***b**", "**హైదరాబాద్**లో", "**Visit https://a.example/x**.", "see https://a.example/a_b, then"]) {
      expect(serializeInline(parseInline(s)), s).toBe(s);
    }
  });

  it("keeps spaces and line breaks outside the signs", () => {
    expect(serializeInline([{ text: "buy " }, { text: " now ", bold: true }, { text: "!" }])).toBe("buy  **now** !");
    expect(serializeInline([{ text: "a\n\nb", bold: true }])).toBe("**a**\n\n**b**");
    expect(serializeInline([{ text: "   ", bold: true }])).toBe("   ");
  });

  it("drops a link it could not read back, keeping the words", () => {
    const bad: Run[] = [{ text: "a ] b", href: "https://a.example" }];
    expect(serializeInline(bad)).toBe("a ] b");
    expect(serializeInline([{ text: "x", href: "javascript:alert(1)" }])).toBe("x");
    expect(serializeInline([{ text: "x", href: "https://a.example/a (1)" }])).toBe("[x](https://a.example/a%20(1%29)");
  });
});

describe("formatting where content leaves the app", () => {
  const article = doc(["title", "Our *new* loaf"], ["paragraph", "Get **free** shipping <today>. [Order](https://bakery.example)"], ["list_item", "*Fresh* daily"]);

  it("becomes HTML in articles and emails, escaped", () => {
    const html = docToHtml(article, "blog");
    expect(html).toContain('<p>Get <strong>free</strong> shipping &lt;today&gt;. <a href="https://bakery.example">Order</a></p>');
    expect(html).toContain("<li><em>Fresh</em> daily</li>");
    expect(emailParts(article, "email").plainText).toContain("Get free shipping <today>. Order (https://bakery.example)");
  });

  it("is removed from a long-form draft posted to a social network", () => {
    expect(postText("blog", article).text).not.toContain("*");
  });

  it("leaves social posts exactly as typed", () => {
    const post = doc(["body", "Sale **today** *only"]);
    expect(postText("social_post", post).text).toBe("Sale **today** *only");
    expect(withoutMarks("social_post", post)).toBe(post);
    expect(docToHtml(post, "social_post")).toBe("<p>Sale **today** *only</p>");
  });

  it("does not let formatting hide a banned word or a required line", () => {
    const rules = { bannedWords: ["cheap bread"], requiredDisclaimers: ["Free shipping on orders over $40."] };
    const checked = validateDoc("blog", doc(["paragraph", "**cheap** bread. **Free shipping** on orders over $40."]), "blog", rules);
    expect(checked.issues.map((i) => i.code)).toEqual(["banned_word"]);
  });
});
