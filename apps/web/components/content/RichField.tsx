"use client";
import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { canLink, parseInline } from "@arcatic/core";
import { Bold, Italic, Link2 } from "lucide-react";
import { Button, cn } from "@arcatic/ui";
import { fromEditorDoc, toEditorDoc } from "@/lib/rich";

// only what the published page or email can show; headings, lists and quotes are blocks of their own
const EXTENSIONS = [
  StarterKit.configure({
    blockquote: false, bulletList: false, code: false, codeBlock: false, heading: false, horizontalRule: false,
    listItem: false, listKeymap: false, orderedList: false, strike: false, underline: false, trailingNode: false,
    link: { openOnClick: false, autolink: false, linkOnPaste: false, isAllowedUri: (url) => /^https?:\/\//i.test(url) },
  }),
];

export default function RichField({ value, onChange, label, readOnly }: { value: string; onChange: (text: string) => void; label: string; readOnly: boolean }) {
  const written = useRef(value);          // the text the editor already shows
  const change = useRef(onChange);
  change.current = onChange;
  const [linking, setLinking] = useState(false);
  const [url, setUrl] = useState("");
  const [err, setErr] = useState("");

  const editor = useEditor({
    extensions: EXTENSIONS,
    content: toEditorDoc(value),
    editable: !readOnly,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        role: "textbox", "aria-multiline": "true", "aria-label": label,
        class: "-mx-2 min-h-12 w-[calc(100%+1rem)] rounded-[10px] border border-transparent px-2 py-1.5 text-[15px] leading-relaxed text-[var(--text)] outline-none transition-[border-color,box-shadow,background-color] duration-[var(--dur)] hover:bg-[var(--bg)] focus:border-[var(--accent)] focus:bg-transparent focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_18%,transparent)] [&_a]:text-[var(--accent-ink)] [&_a]:underline [&_a]:underline-offset-2 [&_p+p]:mt-3 [&_strong]:font-semibold",
      },
    },
    onUpdate: ({ editor: e }) => {
      written.current = fromEditorDoc(e.getJSON());
      change.current(written.current);
    },
    // signs that arrived all at once (voice typing, some keyboards) are still plain characters here but
    // formatting when published: on leaving the field, show it the way it will be read
    onBlur: ({ editor: e }) => {
      const reads = parseInline(written.current).map((run) => run.text).join("");
      if (reads !== e.getText({ blockSeparator: "\n\n" })) e.commands.setContent(toEditorDoc(written.current), { emitUpdate: false });
    },
  });

  // the text can change from outside: an alternative picked, a link suggestion accepted, changes discarded
  useEffect(() => {
    if (!editor || value === written.current) return;
    written.current = value;
    editor.commands.setContent(toEditorDoc(value), { emitUpdate: false });
  }, [editor, value]);
  useEffect(() => { editor?.setEditable(!readOnly, false); }, [editor, readOnly]);

  const on = useEditorState({
    editor,
    selector: ({ editor: e }) => ({ bold: !!e?.isActive("bold"), italic: !!e?.isActive("italic"), link: !!e?.isActive("link") }),
  });

  function applyLink() {
    if (!editor) return;
    const href = url.trim();
    if (!/^https?:\/\/\S+$/i.test(href)) return setErr("Enter a full address starting with https://");
    const chain = editor.chain().focus().extendMarkRange("link");
    chain.run();
    const { from, to } = editor.state.selection;
    const words = editor.state.doc.textBetween(from, to, "\n");
    if (!words) return setErr("Select the words to link first.");
    if (!canLink(words)) return setErr("Link up to 200 characters on one line, without ] in them.");
    editor.chain().focus().setLink({ href }).run();
    setLinking(false);
    setErr("");
  }

  const tool = (name: string, active: boolean | undefined, act: () => void, face: React.ReactNode) => (
    <button type="button" aria-label={name} aria-pressed={!!active} title={name}
      className={cn("inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-[8px] px-2 text-[13px] transition-colors duration-[var(--dur)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ring)]",
        active ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]" : "text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]")}
      onMouseDown={(e) => e.preventDefault()}   // keeps the selected words selected
      onClick={act}>{face}</button>
  );

  return (
    <div className="flex flex-col gap-1">
      {!readOnly && (
        <div className="-ml-1 flex gap-0.5" role="toolbar" aria-label={`${label} formatting`}>
          {tool("Bold", on?.bold, () => editor?.chain().focus().toggleBold().run(), <Bold size={15} aria-hidden />)}
          {tool("Italic", on?.italic, () => editor?.chain().focus().toggleItalic().run(), <Italic size={15} aria-hidden />)}
          {tool("Link", on?.link, () => { setErr(""); setUrl((editor?.getAttributes("link").href as string | undefined) ?? ""); setLinking((v) => !v); }, <><Link2 size={15} aria-hidden />Link</>)}
        </div>
      )}
      {linking && !readOnly && (
        <div className="flex flex-wrap items-center gap-2 rounded-[10px] bg-[var(--surface-2)] p-2">
          <input className="field field-sm max-w-xs min-w-40 flex-1" type="url" autoFocus aria-label="Link address" placeholder="https://" value={url}
            onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyLink(); } }} />
          <Button type="button" variant="secondary" size="sm" onClick={applyLink}>Apply</Button>
          {on?.link && <Button type="button" variant="ghost" size="sm" onClick={() => { editor?.chain().focus().extendMarkRange("link").unsetLink().run(); setLinking(false); }}>Remove link</Button>}
          {err && <p className="w-full text-[13px] text-[var(--danger)]" role="alert">{err}</p>}
        </div>
      )}
      <EditorContent editor={editor} />
    </div>
  );
}
