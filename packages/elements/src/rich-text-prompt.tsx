import { hasRichContent } from "@fm-notes/core";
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
  LoaderCircle,
  Quote,
  Strikethrough,
  Terminal,
  Underline,
} from "lucide-react";
import { type ReactNode, type Ref, useImperativeHandle, useRef, useState } from "react";
import { useElementsHost } from "./context";
import { ImageNode, insertImageFiles, splitImageFiles } from "./images/image-node";

/** Acciones que el contenedor del composer puede disparar (botón de adjuntar, zona de soltar). */
export interface RichTextPromptHandle {
  /** Las imágenes se suben y se insertan en el texto; el resto va a `onOtherFiles`. */
  addFiles: (files: Iterable<File>) => void;
}

export interface RichTextPromptProps {
  placeholder?: string;
  onSubmit: (doc: unknown, plain: string) => void;
  /** Archivos que no son imágenes (video, audio, documentos): cada uno se guarda aparte. */
  onOtherFiles?: (files: File[]) => void;
  footerLeft?: ReactNode;
  ref?: Ref<RichTextPromptHandle>;
}

/**
 * Composer estilo chat con texto enriquecido (TipTap + StarterKit) e imágenes incrustadas.
 * Soporta barra de formato, atajos de teclado y sintaxis Markdown.
 */
export function RichTextPrompt({
  placeholder = "Escribe una nota, pega un enlace o suelta un archivo…",
  onSubmit,
  onOtherFiles,
  footerLeft,
  ref,
}: RichTextPromptProps) {
  const { uploadFile } = useElementsHost();
  const onSubmitRef = useRef(onSubmit);
  onSubmitRef.current = onSubmit;
  const onOtherFilesRef = useRef(onOtherFiles);
  onOtherFilesRef.current = onOtherFiles;
  const editorRef = useRef<ReturnType<typeof useEditor>>(null);
  const [uploads, setUploads] = useState(0);
  const uploadsRef = useRef(0);
  uploadsRef.current = uploads;

  /** Devuelve `true` si había archivos que atender. */
  const addFiles = (files: Iterable<File>) => {
    const { images, others } = splitImageFiles(files);
    if (others.length > 0) onOtherFilesRef.current?.(others);
    const current = editorRef.current;
    if (images.length > 0 && current) {
      setUploads((n) => n + 1);
      insertImageFiles(current, images, uploadFile)
        .catch((err: unknown) => console.error("No se pudo subir la imagen", err))
        .finally(() => setUploads((n) => n - 1));
    }
    return images.length + others.length > 0;
  };
  const addFilesRef = useRef(addFiles);
  addFilesRef.current = addFiles;
  useImperativeHandle(ref, () => ({ addFiles: (files) => void addFilesRef.current(files) }), []);

  /** Envía el contenido si hay texto o imágenes y no queda ninguna imagen subiéndose. */
  const submitFrom = (current: NonNullable<ReturnType<typeof useEditor>>, refocus: boolean) => {
    const plain = current.getText().trim();
    const doc = current.getJSON();
    if (uploadsRef.current > 0 || !hasRichContent(doc, plain)) return;
    current.commands.clearContent(true);
    if (refocus) current.commands.focus();
    onSubmitRef.current(doc, plain);
  };

  const editor = useEditor({
    extensions: [StarterKit, ImageNode],
    content: "",
    editorProps: {
      attributes: {
        class:
          "prose prose-sm dark:prose-invert max-w-none min-h-32 max-h-64 overflow-y-auto px-3 py-2 text-sm outline-none [&_img]:max-h-40 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0",
      },
      handlePaste: (_view, event) => addFilesRef.current(event.clipboardData?.files ?? []),
      handleDrop: (_view, event) => addFilesRef.current(event.dataTransfer?.files ?? []),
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
        submitFrom(current, false);
        return true;
      },
    },
  });
  editorRef.current = editor;

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      isEmpty: !e || !hasRichContent(e.getJSON(), e.getText()),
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

  const submit = () => {
    if (editor) submitFrom(editor, true);
  };

  const isEmpty = state?.isEmpty ?? true;
  const uploading = uploads > 0;
  const cannotSubmit = isEmpty || uploading;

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
          disabled={cannotSubmit}
          onClick={submit}
          aria-label="Añadir nota"
          title={uploading ? "Subiendo imagen…" : "Añadir (Enter)"}
          className={cn(
            "inline-flex size-8 shrink-0 items-center justify-center rounded-lg transition",
            cannotSubmit
              ? "cursor-not-allowed bg-surface text-ink-muted/50"
              : "bg-accent text-white shadow-xs hover:opacity-90",
          )}
        >
          {uploading ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <ArrowUp className="size-4" />
          )}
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
