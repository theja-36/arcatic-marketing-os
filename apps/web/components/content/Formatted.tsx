import { parseInline } from "@arcatic/core";

/** A block's bold, italic and links as they will be published. Links open in a new tab. */
export function Formatted({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((r, i) => {
        let node: React.ReactNode = r.text;
        if (r.href) node = <a className="underline decoration-[color-mix(in_srgb,currentColor_45%,transparent)] underline-offset-2 hover:decoration-current" href={r.href} target="_blank" rel="noreferrer noopener">{node}</a>;
        if (r.italic) node = <em>{node}</em>;
        if (r.bold) node = <strong>{node}</strong>;
        return <span key={i}>{node}</span>;
      })}
    </>
  );
}
