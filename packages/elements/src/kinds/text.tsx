import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Type } from "lucide-react";
import { useEffect, useRef } from "react";
import { useElementsHost } from "../context";
import { useDebouncedCallback } from "../hooks/use-debounced";
import { ImageNode, insertImageFiles, splitImageFiles } from "../images/image-node";
import { ImageUrlsProvider } from "../images/image-urls";
import type { ElementDefinition, ElementViewProps } from "../types";

/** Texto enriquecido que también puede contener imágenes, con texto arriba o abajo de ellas. */
function TextView({ element, payload, onChange }: ElementViewProps<"text">) {
  const { uploadFile } = useElementsHost();
  const save = useDebouncedCallback(onChange, 500);
  // Los manejadores de ProseMirror se crean una vez: leen el editor por referencia.
  const editorRef = useRef<ReturnType<typeof useEditor>>(null);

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
    content: (payload.doc as object | null) ?? "",
    editorProps: {
      attributes: {
        class:
          "prose prose-sm dark:prose-invert max-w-none w-full outline-none [&_p:first-child]:mt-0 [&_p:last-child]:mb-0",
      },
      handlePaste: (_view, event) => pasteImages(event.clipboardData?.files),
      handleDrop: (_view, event) => pasteImages(event.dataTransfer?.files),
    },
    onUpdate: ({ editor }) =>
      save({ kind: "text", doc: editor.getJSON(), plain: editor.getText() }),
  });
  editorRef.current = editor;

  // Cambios llegados desde otro dispositivo: se aplican si no se está editando aquí.
  useEffect(() => {
    if (!editor || editor.isFocused) return;
    const incoming = payload.doc ?? null;
    if (JSON.stringify(incoming) !== JSON.stringify(editor.getJSON())) {
      editor.commands.setContent((incoming as object | null) ?? "", { emitUpdate: false });
    }
  }, [editor, payload.doc]);

  return (
    // Un backend anterior a las imágenes en texto no envía `fileUrls`: la web se despliega sola
    // en Vercel y Convex a mano, así que durante un rato pueden convivir versiones distintas.
    <ImageUrlsProvider urls={element.fileUrls ?? {}}>
      <EditorContent editor={editor} />
    </ImageUrlsProvider>
  );
}

export const textElement: ElementDefinition<"text"> = {
  kind: "text",
  label: "Texto",
  icon: Type,
  View: TextView,
};
