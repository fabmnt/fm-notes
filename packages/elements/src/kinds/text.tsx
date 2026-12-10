import { trimRichTextDoc } from "@fm-notes/core";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Type } from "lucide-react";
import { useEffect, useRef } from "react";
import { useElementsHost } from "../context";
import { useDebouncedCallback } from "../hooks/use-debounced";
import { ImageNode, insertImageFiles, splitImageFiles } from "../images/image-node";
import { ImageUrlsProvider } from "../images/image-urls";
import { RichTextToolbar } from "../rich-text-toolbar";
import type { ElementDefinition, ElementViewProps } from "../types";

/** Texto enriquecido que también puede contener imágenes, con texto arriba o abajo de ellas. */
function TextView({ element, payload, onChange, expanded = false }: ElementViewProps<"text">) {
  const { uploadFile } = useElementsHost();
  const save = useDebouncedCallback(onChange, 500);
  // Los manejadores de ProseMirror se crean una vez: leen el editor por referencia.
  const editorRef = useRef<ReturnType<typeof useEditor>>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const dirtyRef = useRef(false);

  const pasteImages = (files: FileList | undefined | null) => {
    const { images } = splitImageFiles(files ?? []);
    const current = editorRef.current;
    if (images.length === 0 || !current) return false;
    insertImageFiles(current, images, uploadFile).catch((err: unknown) =>
      console.error("No se pudo subir la imagen", err),
    );
    return true;
  };

  const editor = useEditor({
    extensions: [StarterKit, ImageNode],
    content: (trimRichTextDoc(payload.doc) as object | null) ?? "",
    editorProps: {
      attributes: {
        class: "prose prose-sm dark:prose-invert fm-richtext max-w-none w-full outline-none",
      },
      handlePaste: (_view, event) => pasteImages(event.clipboardData?.files),
      handleDrop: (_view, event) => pasteImages(event.dataTransfer?.files),
    },
    onUpdate: ({ editor: current }) => {
      dirtyRef.current = true;
      save({ kind: "text", doc: current.getJSON(), plain: current.getText() });
    },
  });
  editorRef.current = editor;

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const onFocusOut = (event: FocusEvent) => {
      if (wrapper.contains(event.relatedTarget as Node | null)) return;
      const current = editorRef.current;
      if (!dirtyRef.current || !current) return;
      dirtyRef.current = false;
      const raw = current.getJSON();
      const trimmed = trimRichTextDoc(raw);
      if (trimmed === raw) return;
      current.commands.setContent(trimmed as object, { emitUpdate: false });
      save({ kind: "text", doc: trimmed, plain: current.getText().trim() });
    };
    wrapper.addEventListener("focusout", onFocusOut);
    return () => wrapper.removeEventListener("focusout", onFocusOut);
  }, [save]);

  // Cambios llegados desde otro dispositivo: se aplican si no se está editando aquí.
  useEffect(() => {
    if (!editor || editor.isFocused) return;
    const incoming = trimRichTextDoc(payload.doc ?? null);
    if (JSON.stringify(incoming) !== JSON.stringify(trimRichTextDoc(editor.getJSON()))) {
      editor.commands.setContent((incoming as object | null) ?? "", { emitUpdate: false });
    }
  }, [editor, payload.doc]);

  return (
    // Un backend anterior a las imágenes en texto no envía `fileUrls`: la web se despliega sola
    // en Vercel y Convex a mano, así que durante un rato pueden convivir versiones distintas.
    <ImageUrlsProvider urls={element.fileUrls ?? {}}>
      <div ref={wrapperRef} className="group/editor flex flex-col">
        <EditorContent editor={editor} className="min-h-6" />
        {/* Reserva el espacio de la barra y permite llegar a ella con Tab desde el editor. */}
        <RichTextToolbar
          editor={editor}
          className={
            expanded
              ? "order-first mb-3 rounded-lg border border-border bg-surface-muted/70 px-1.5 py-1"
              : "invisible order-first mb-2 gap-0 rounded-lg border border-border/80 bg-surface-elevated px-0.5 py-0.5 shadow-xs group-focus-within/editor:visible"
          }
        />
      </div>
    </ImageUrlsProvider>
  );
}

export const textElement: ElementDefinition<"text"> = {
  kind: "text",
  label: "Texto",
  icon: Type,
  View: TextView,
};
