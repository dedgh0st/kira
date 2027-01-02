"use client";
import { useState, useId } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import {
  Bold,
  Italic,
  Heading2,
  Strikethrough,
  List,
  ListOrdered,
  Link,
  Code,
  SquareCode,
  Table2,
  Undo2,
  Redo2,
  Unlink,
  Check,
  X,
  type LucideIcon,
} from "lucide-react";
import { type Body, editorContent, safeLink, body } from "@/lib/rich";
import { Button } from "./ui/button";

export type RichProps = {
  reviewKey?: string;
  name: string;
  value: Body;
  update: (value: Body) => void;
};
export default function RichField({ reviewKey, name, value, update }: RichProps) {
  const label = useId();
  const [link, show] = useState<string>();
  const [problem, notice] = useState("");
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2] },
        horizontalRule: false,
        blockquote: false,
        underline: false,
        link: { openOnClick: false, autolink: false, linkOnPaste: false, isAllowedUri: safeLink },
      }),
      TableKit.configure({ table: { resizable: false } }),
    ],
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    content: editorContent(value),
    editorProps: {
      attributes: {
        role: "textbox",
        "data-review": reviewKey ?? "",
        "aria-multiline": "true",
        "aria-label": name,
        spellcheck: "false",
      },
      // Never parse clipboard HTML or fetch embedded resources. Files are handled by the evidence editor.
      transformPastedHTML: () => "",
      handleDOMEvents: {
        paste: (view, event) => {
          if (event.clipboardData?.files.length) return true;
          if (!event.clipboardData?.types.includes("text/html")) return false;
          event.preventDefault();
          const text = event.clipboardData.getData("text/plain");
          if (text) view.pasteText(text, event);
          return true;
        },
        drop: (_, event) => !!event.dataTransfer?.files.length,
      },
    },
    onUpdate: ({ editor }) => {
      const json = editor.getJSON();
      if (!body.safeParse(json).success) {
        editor.commands.undo();
        notice("This change exceeds the supported formatting, table or text limits.");
        return;
      }
      notice("");
      update(json);
    },
  });
  if (!editor) return <div className="rich-loading">{name}</div>;
  const table = editor.isActive("table");
  const cmd = (
    icon: LucideIcon,
    title: string,
    execute: () => void,
    format?: string,
    disabled = false,
  ) => {
    const Icon = icon;
    return (
      <button
        type="button"
        title={title}
        aria-label={title}
        disabled={disabled}
        aria-pressed={format ? editor.isActive(format) : undefined}
        onMouseDown={(e) => e.preventDefault()}
        onClick={execute}
      >
        <Icon />
      </button>
    );
  };
  function accept() {
    if (!editor || !safeLink(link)) return;
    const action = editor.chain().focus().extendMarkRange("link");
    if (editor.state.selection.empty && !editor.isActive("link"))
      action
        .insertContent({
          type: "text",
          text: link,
          marks: [{ type: "link", attrs: { href: link } }],
        })
        .run();
    else action.setLink({ href: link }).run();
    show(undefined);
  }
  return (
    <div className="rich-field">
      <div id={label} className="field-label">
        {name}
      </div>
      <div className="rich-box">
        <fieldset className="format-bar" aria-label={name + " formatting"}>
          {cmd(Bold, "Bold", () => editor.chain().focus().toggleBold().run(), "bold")}
          {cmd(Italic, "Italic", () => editor.chain().focus().toggleItalic().run(), "italic")}
          {cmd(
            Strikethrough,
            "Strikethrough",
            () => editor.chain().focus().toggleStrike().run(),
            "strike",
          )}
          <span />
          {cmd(
            Heading2,
            "Heading",
            () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
            "heading",
          )}
          {cmd(
            List,
            "Bullet list",
            () => editor.chain().focus().toggleBulletList().run(),
            "bulletList",
          )}
          {cmd(
            ListOrdered,
            "Numbered list",
            () => editor.chain().focus().toggleOrderedList().run(),
            "orderedList",
          )}
          <span />
          {cmd(Link, "Link", () => show(editor.getAttributes("link").href ?? ""), "link")}
          {cmd(Code, "Inline code", () => editor.chain().focus().toggleCode().run(), "code")}
          {cmd(
            SquareCode,
            "Code block",
            () => editor.chain().focus().toggleCodeBlock().run(),
            "codeBlock",
          )}
          {cmd(
            Table2,
            "Insert table",
            () =>
              editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
            "table",
            table,
          )}
          <div className="grow" />
          {cmd(
            Undo2,
            "Undo",
            () => editor.chain().focus().undo().run(),
            undefined,
            !editor.can().undo(),
          )}
          {cmd(
            Redo2,
            "Redo",
            () => editor.chain().focus().redo().run(),
            undefined,
            !editor.can().redo(),
          )}
        </fieldset>
        {link !== undefined && (
          <div className="row rich-link">
            <input
              type="url"
              aria-label="Link URL"
              value={link}
              placeholder="https://…"
              onChange={(e) => show(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  accept();
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  show(undefined);
                }
              }}
            />
            <Button
              type="button"
              size="icon"
              title="Apply link"
              disabled={!safeLink(link)}
              onClick={accept}
            >
              <Check />
            </Button>
            {editor.isActive("link") && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                title="Unlink"
                onClick={() => {
                  editor.chain().focus().extendMarkRange("link").unsetLink().run();
                  show(undefined);
                }}
              >
                <Unlink />
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              title="Dismiss"
              onClick={() => show(undefined)}
            >
              <X />
            </Button>
          </div>
        )}
        {table && (
          <div className="table-actions">
            <button type="button" onClick={() => editor.chain().focus().addRowAfter().run()}>
              + Row
            </button>
            <button type="button" onClick={() => editor.chain().focus().addColumnAfter().run()}>
              + Column
            </button>
            <button type="button" onClick={() => editor.chain().focus().deleteRow().run()}>
              Delete row
            </button>
            <button type="button" onClick={() => editor.chain().focus().deleteColumn().run()}>
              Delete column
            </button>
            <button type="button" onClick={() => editor.chain().focus().deleteTable().run()}>
              Remove table
            </button>
          </div>
        )}
        <EditorContent editor={editor} />
      </div>
      {problem && <p role="alert">{problem}</p>}
    </div>
  );
}
