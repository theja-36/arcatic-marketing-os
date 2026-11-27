"use client";
import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { canLink, parseInline } from "@arcatic/core";
import { Button, Input, cn } from "@arcatic/ui";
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
        class: "min-h-12 w-full rounded-md border border-transparent p-1 text-sm outline-none focus:border-[var(--border)] [&_a]:text-[var(--accent)] [&_a]:underline [&_p+p]:mt-3 [&_strong]:font-semibold",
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
      className={cn("h-8 min-w-8 rounded border border-[var(--border)] px-2 text-xs", active ? "bg-[var(--surface-2)] font-semibold" : "bg-[var(--surface)]")}
      onMouseDown={(e) => e.preventDefault()}   // keeps the selected words selected
      onClick={act}>{face}</button>
  );

  return (
    <div className="flex flex-col gap-1">
      {!readOnly && (
        <div className="flex gap-1" role="toolbar" aria-label={`${label} formatting`}>
          {tool("Bold", on?.bold, () => editor?.chain().focus().toggleBold().run(), <b>B</b>)}
          {tool("Italic", on?.italic, () => editor?.chain().focus().toggleItalic().run(), <i>I</i>)}
          {tool("Link", on?.link, () => { setErr(""); setUrl((editor?.getAttributes("link").href as string | undefined) ?? ""); setLinking((v) => !v); }, "Link")}
        </div>
      )}
      {linking && !readOnly && (
        <div className="flex flex-wrap items-center gap-2">
          <Input className="h-8 max-w-xs flex-1 text-sm" type="url" autoFocus aria-label="Link address" placeholder="https://" value={url}
            onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyLink(); } }} />
          <Button type="button" variant="secondary" className="h-8 px-3 text-xs" onClick={applyLink}>Apply</Button>
          {on?.link && <Button type="button" variant="ghost" className="h-8 px-3 text-xs" onClick={() => { editor?.chain().focus().extendMarkRange("link").unsetLink().run(); setLinking(false); }}>Remove link</Button>}
          {err && <p className="w-full text-xs text-[var(--danger)]" role="alert">{err}</p>}
        </div>
      )}
      <EditorContent editor={editor} />
    </div>
  );
}
