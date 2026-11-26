// Writes ONE env field from stdin into an env file. Never prints the value.
//   node scripts/staging/set-env-field.mjs <file> <FIELD>   (value arrives on stdin)
// - replaces the existing `FIELD=` line in place (or appends one), keeps every other line byte-for-byte
// - atomic: temp file in the same directory, then rename; mode of the original file is preserved
import { chmodSync, existsSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";

const [file, field] = process.argv.slice(2);
if (!file || !field || !/^[A-Z][A-Z0-9_]*$/.test(field)) {
  console.error("usage: set-env-field.mjs <file> <FIELD>  (value on stdin)");
  process.exit(2);
}
if (!existsSync(file)) {
  console.error(`${file} does not exist; refusing to create it.`);
  process.exit(2);
}

const chunks = [];
for await (const c of process.stdin) chunks.push(c);
const value = Buffer.concat(chunks).toString("utf8");
if (value.length === 0 || /[\s\u0000-\u001f\u007f]/.test(value)) {
  // diagnostics describe character CLASSES only, never the value
  const spaces = (value.match(/ /g) ?? []).length;
  const ctl = [...new Set([...value].filter((c) => /[\u0000-\u001f\u007f]/.test(c)).map((c) => "0x" + c.charCodeAt(0).toString(16)))];
  console.error(
    `Value is empty or contains whitespace/control characters; nothing written. (length ${value.length}, spaces ${spaces}, control codes: ${ctl.join(",") || "none"})`,
  );
  process.exit(3);
}

const original = readFileSync(file, "utf8");
const mode = statSync(file).mode & 0o777;
const lines = original.split("\n");
const hits = lines.flatMap((l, i) => (l.startsWith(`${field}=`) ? [i] : []));
if (hits.length > 1) {
  console.error(`${field} appears ${hits.length} times in ${file}; refusing to guess.`);
  process.exit(4);
}
if (hits.length === 1) {
  lines[hits[0]] = `${field}=${value}`;
} else {
  if (lines[lines.length - 1] === "") lines.pop();
  lines.push(`${field}=${value}`, "");
}

const tmp = `${file}.tmp.${process.pid}`;
writeFileSync(tmp, lines.join("\n"), { mode: 0o600, flag: "wx" });
chmodSync(tmp, mode);
renameSync(tmp, file);
console.log(`${field}: saved to ${file} (value not displayed).`);
