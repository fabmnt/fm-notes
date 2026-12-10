import { cn } from "@fm-notes/ui";
import { type Editor, useEditorState } from "@tiptap/react";
import {
  Bold,
  Code,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Quote,
  Strikethrough,
  Terminal,
  Underline,
} from "lucide-react";
import type { ReactNode } from "react";

interface RichTextToolbarProps {
  editor: Editor | null;
  className?: string;
}

/** Barra compacta de formato compartida entre el composer y los elementos de texto existentes. */
export function RichTextToolbar({ editor, className }: RichTextToolbarProps) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e?.isActive("bold") ?? false,
      italic: e?.isActive("italic") ?? false,
      underline: e?.isActive("underline") ?? false,
      strike: e?.isActive("strike") ?? false,
      code: e?.isActive("code") ?? false,
      heading: e?.isActive("heading", { level: 2 }) ?? false,
      bulletList: e?.isActive("bulletList") ?? false,
      orderedList: e?.isActive("orderedList") ?? false,
      blockquote: e?.isActive("blockquote") ?? false,
      codeBlock: e?.isActive("codeBlock") ?? false,
    }),
  });

  return (
    <div
      role="toolbar"
      aria-label="Formato de texto"
      onMouseDown={(e) => {
        // Mantiene el foco en el editor incluso al pulsar en los huecos entre botones.
        e.preventDefault();
      }}
      className={cn("flex flex-wrap items-center gap-0.5", className)}
    >
      <FormatBtn
        label="Negrita"
        active={state?.bold}
        onClick={() => editor?.chain().focus().toggleBold().run()}
      >
        <Bold className="size-3.5" />
      </FormatBtn>
      <FormatBtn
        label="Cursiva"
        active={state?.italic}
        onClick={() => editor?.chain().focus().toggleItalic().run()}
      >
        <Italic className="size-3.5" />
      </FormatBtn>
      <FormatBtn
        label="Subrayado"
        active={state?.underline}
        onClick={() => editor?.chain().focus().toggleUnderline().run()}
      >
        <Underline className="size-3.5" />
      </FormatBtn>
      <FormatBtn
        label="Tachado"
        active={state?.strike}
        onClick={() => editor?.chain().focus().toggleStrike().run()}
      >
        <Strikethrough className="size-3.5" />
      </FormatBtn>
      <FormatBtn
        label="Código en línea"
        active={state?.code}
        onClick={() => editor?.chain().focus().toggleCode().run()}
      >
        <Code className="size-3.5" />
      </FormatBtn>
      <span className="mx-1 h-3.5 w-px bg-border" aria-hidden />
      <FormatBtn
        label="Encabezado"
        active={state?.heading}
        onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
      >
        <Heading2 className="size-3.5" />
      </FormatBtn>
      <FormatBtn
        label="Lista con viñetas"
        active={state?.bulletList}
        onClick={() => editor?.chain().focus().toggleBulletList().run()}
      >
        <List className="size-3.5" />
      </FormatBtn>
      <FormatBtn
        label="Lista numerada"
        active={state?.orderedList}
        onClick={() => editor?.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered className="size-3.5" />
      </FormatBtn>
      <FormatBtn
        label="Cita"
        active={state?.blockquote}
        onClick={() => editor?.chain().focus().toggleBlockquote().run()}
      >
        <Quote className="size-3.5" />
      </FormatBtn>
      <FormatBtn
        label="Bloque de código"
        active={state?.codeBlock}
        onClick={() => editor?.chain().focus().toggleCodeBlock().run()}
      >
        <Terminal className="size-3.5" />
      </FormatBtn>
    </div>
  );
}

function FormatBtn({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={label}
      onMouseDown={(e) => {
        // Mantiene el foco en el editor al pulsar botones de formato.
        e.preventDefault();
      }}
      onClick={onClick}
      className={cn(
        "rounded-md p-1 transition",
        active ? "bg-accent/15 text-accent" : "text-ink-muted hover:bg-surface hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}
