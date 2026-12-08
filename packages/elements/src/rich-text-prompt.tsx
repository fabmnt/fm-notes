import { cn } from "@fm-notes/ui";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  ArrowUp,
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
import { type ReactNode, useCallback, useRef } from "react";

export interface RichTextPromptProps {
  placeholder?: string;
  onSubmit: (doc: unknown, plain: string) => void;
  onPasteFiles?: (files: FileList) => void;
  footerLeft?: ReactNode;
}

/**
 * Composer estilo chat con texto enriquecido (TipTap + StarterKit).
 * Soporta barra de formato, atajos de teclado y sintaxis Markdown.
 */
export function RichTextPrompt({
  placeholder = "Escribe una nota, pega un enlace o suelta un archivo…",
  onSubmit,
  onPasteFiles,
  footerLeft,
}: RichTextPromptProps) {
  const onSubmitRef = useRef(onSubmit);
  onSubmitRef.current = onSubmit;
  const onPasteFilesRef = useRef(onPasteFiles);
  onPasteFilesRef.current = onPasteFiles;
  const editorRef = useRef<ReturnType<typeof useEditor>>(null);

  const editor = useEditor({
    extensions: [StarterKit],
    content: "",
    editorProps: {
      attributes: {
        class:
          "prose prose-sm dark:prose-invert max-w-none min-h-10 max-h-48 overflow-y-auto px-3 py-2 text-sm outline-none [&_p:first-child]:mt-0 [&_p:last-child]:mb-0",
      },
      handlePaste: (_view, event) => {
        const files = event.clipboardData?.files;
        if (!files || files.length === 0) return false;
        event.preventDefault();
        onPasteFilesRef.current?.(files);
        return true;
      },
      handleKeyDown: (_view, event) => {
        if (event.isComposing || event.key !== "Enter") return false;
        const current = editorRef.current;
        if (!current) return false;
        const modSubmit = event.metaKey || event.ctrlKey;
        if (!modSubmit) {
          if (event.shiftKey || event.altKey) return false;
          // Dentro de listas o bloques de código, Enter sigue el comportamiento natural del editor.
          if (
            current.isActive("bulletList") ||
            current.isActive("orderedList") ||
            current.isActive("codeBlock")
          ) {
            return false;
          }
        }
        event.preventDefault();
        const plain = current.getText().trim();
        if (!plain) return true;
        const doc = current.getJSON();
        current.commands.clearContent(true);
        onSubmitRef.current(doc, plain);
        return true;
      },
    },
  });
  editorRef.current = editor;

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      isEmpty: !e || e.getText().trim().length === 0,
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

  const submit = useCallback(() => {
    if (!editor) return;
    const plain = editor.getText().trim();
    if (!plain) return;
    const doc = editor.getJSON();
    editor.commands.clearContent(true);
    editor.commands.focus();
    onSubmitRef.current(doc, plain);
  }, [editor]);

  const isEmpty = state?.isEmpty ?? true;

  return (
    <div className="flex flex-col">
      {/* Barra compacta de formato */}
      <div className="flex flex-wrap items-center gap-0.5 border-b border-border/60 px-2 py-1">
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

      {/* Área de edición con placeholder superpuesto */}
      <div className="relative">
        {isEmpty && (
          <span className="pointer-events-none absolute top-2 left-3 select-none text-sm text-ink-muted">
            {placeholder}
          </span>
        )}
        <EditorContent editor={editor} />
      </div>

      {/* Fila inferior: opciones de elementos + botón de enviar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 pb-2 pt-1">
        <div className="flex flex-wrap items-center gap-1">{footerLeft}</div>
        <button
          type="button"
          disabled={isEmpty}
          onClick={submit}
          aria-label="Añadir nota"
          title="Añadir (Enter)"
          className={cn(
            "inline-flex size-8 shrink-0 items-center justify-center rounded-lg transition",
            isEmpty
              ? "cursor-not-allowed bg-surface text-ink-muted/50"
              : "bg-accent text-white shadow-xs hover:opacity-90",
          )}
        >
          <ArrowUp className="size-4" />
        </button>
      </div>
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
        "rounded-md p-1.5 transition",
        active ? "bg-accent/15 text-accent" : "text-ink-muted hover:bg-surface hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}
