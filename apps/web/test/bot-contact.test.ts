import { describe, expect, it } from "vitest";
import { botContact } from "../lib/bot-contact";

describe("/bot contact", () => {
  it("counts only a real-looking address, so nothing or a placeholder keeps the page unpublished", () => {
    for (const v of [undefined, "", "  ", "replace-with-contact-email", "<contact address>", "a@b"]) expect(botContact(v)).toBeNull();
    expect(botContact(" bots@example.com ")).toBe("bots@example.com");
  });
});
