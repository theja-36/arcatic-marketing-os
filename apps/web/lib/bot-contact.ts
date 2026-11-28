/** The address the public /bot page offers, or null: until there is one, the page is not published. */
export function botContact(configured?: string): string | null {
  const v = configured?.trim() ?? "";
  return /^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i.test(v) ? v : null;
}
