import { trimRichTextDoc } from "@fm-notes/core";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Type } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
  const [focused, setFocused] = useState(false);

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
        class:
          "prose prose-sm dark:prose-invert fm-richtext fm-richtext-element max-w-none w-full outline-none",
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
    const onFocusIn = () => setFocused(true);
    const onFocusOut = (e: FocusEvent) => {
      if (wrapper.contains(e.relatedTarget as Node | null)) return;
      setFocused(false);
      const current = editorRef.current;
      if (!dirtyRef.current || !current) return;
      dirtyRef.current = false;
      const raw = current.getJSON();
      const trimmed = trimRichTextDoc(raw);
      if (trimmed !== raw) {
        current.commands.setContent(trimmed as object, { emitUpdate: false });
        save({ kind: "text", doc: trimmed, plain: current.getText().trim() });
      }
    };
    wrapper.addEventListener("focusin", onFocusIn);
    wrapper.addEventListener("focusout", onFocusOut);
    return () => {
      wrapper.removeEventListener("focusin", onFocusIn);
      wrapper.removeEventListener("focusout", onFocusOut);
    };
  }, [save]);

  // Cambios llegados desde otro dispositivo: se aplican si no se está editando aquí.
  useEffect(() => {
    if (!editor || editor.isFocused) return;
    const incoming = trimRichTextDoc(payload.doc ?? null);
    if (JSON.stringify(incoming) !== JSON.stringify(trimRichTextDoc(editor.getJSON()))) {
      editor.commands.setContent((incoming as object | null) ?? "", { emitUpdate: false });
    }
  }, [editor, payload.doc]);

  const showToolbar = expanded || focused;

  return (
    // Un backend anterior a las imágenes en texto no envía `fileUrls`: la web se despliega sola
    // en Vercel y Convex a mano, así que durante un rato pueden convivir versiones distintas.
    <ImageUrlsProvider urls={element.fileUrls ?? {}}>
      <div ref={wrapperRef}>
        {showToolbar && (
          <RichTextToolbar
            editor={editor}
            className={
              expanded
                ? "mb-3 rounded-lg border border-border bg-surface-muted/70 px-1.5 py-1"
                : "mb-2 rounded-lg border border-border/80 bg-surface-elevated px-1 py-0.5 shadow-xs"
            }
          />
        )}
        <EditorContent editor={editor} />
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
