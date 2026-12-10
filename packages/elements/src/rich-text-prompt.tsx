import { hasRichContent } from "@fm-notes/core";
import { cn } from "@fm-notes/ui";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { ArrowUp, LoaderCircle } from "lucide-react";
import { type ReactNode, type Ref, useImperativeHandle, useRef, useState } from "react";
import { useElementsHost } from "./context";
import { ImageNode, insertImageFiles, splitImageFiles } from "./images/image-node";
import { RichTextToolbar } from "./rich-text-toolbar";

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
          "prose prose-sm dark:prose-invert fm-richtext box-content min-h-[2lh] max-h-[2lh] max-w-none overflow-y-auto px-3 py-1.5 text-sm outline-none md:max-h-[8lh] [&_img]:max-h-40",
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

  const isEmpty =
    useEditorState({
      editor,
      selector: ({ editor: e }) => !e || !hasRichContent(e.getJSON(), e.getText()),
    }) ?? true;

  const submit = () => {
    if (editor) submitFrom(editor, true);
  };

  const uploading = uploads > 0;
  const cannotSubmit = isEmpty || uploading;

  return (
    <div className="flex flex-col">
      {/* Barra compacta de formato */}
      <RichTextToolbar editor={editor} className="border-b border-border/60 px-2 py-0.5" />

      {/* Área de edición con placeholder superpuesto */}
      <div className="relative [--fm-image-max-height:10rem]">
        {isEmpty && (
          <span className="pointer-events-none absolute top-1.5 left-3 select-none text-sm text-ink-muted">
            {placeholder}
          </span>
        )}
        <EditorContent editor={editor} />
      </div>

      {/* Fila inferior: opciones de elementos + botón de enviar */}
      <div className="flex items-end justify-between gap-2 px-2 pb-1.5 pt-0.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-0.5">{footerLeft}</div>
        <button
          type="button"
          disabled={cannotSubmit}
          onClick={submit}
          aria-label="Añadir nota"
          title={uploading ? "Subiendo imagen…" : "Añadir (Enter)"}
          className={cn(
            "inline-flex size-7 shrink-0 items-center justify-center rounded-lg transition",
            cannotSubmit
              ? "cursor-not-allowed bg-surface text-ink-muted/50"
              : "bg-accent text-white shadow-xs hover:opacity-90",
          )}
        >
          {uploading ? (
            <LoaderCircle className="size-3.5 animate-spin" />
          ) : (
            <ArrowUp className="size-3.5" />
          )}
        </button>
      </div>
    </div>
  );
}
