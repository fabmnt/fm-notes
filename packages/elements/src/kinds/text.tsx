import { trimRichTextDoc } from "@fm-notes/core";
import { EditorContent, useEditor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import { Type } from "lucide-react";
import { useEffect, useRef } from "react";
import { useElementsHost } from "../context";
import { useDebouncedCallback } from "../hooks/use-debounced";
import { ImageNode, insertImageFiles, splitImageFiles } from "../images/image-node";
import { ImageUrlsProvider } from "../images/image-urls";
import { RichTextToolbar } from "../rich-text-toolbar";
import type { ElementDefinition, ElementViewProps } from "../types";

const TEXT_FORMAT_MENU = "textFormatMenu";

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
      if (!current) return;
      current.view.dispatch(current.state.tr.setMeta(TEXT_FORMAT_MENU, "hide"));
      if (!dirtyRef.current) return;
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
      <div ref={wrapperRef} className="relative">
        <EditorContent editor={editor} className="min-h-6" />
        {editor && (
          <BubbleMenu
            editor={editor}
            pluginKey={TEXT_FORMAT_MENU}
            updateDelay={0}
            // El área desplazable del diálogo puede recortar el menú encima de la selección.
            options={
              expanded
                ? {
                    strategy: "fixed",
                    scrollTarget: wrapperRef.current?.parentElement ?? undefined,
                  }
                : undefined
            }
            className="z-30 max-w-[calc(100vw-1rem)] rounded-lg border border-border bg-surface-elevated p-1 shadow-md"
            shouldShow={({ editor: current, element, view, state, from, to }) =>
              current.isEditable &&
              (view.hasFocus() || element.contains(document.activeElement)) &&
              state.doc.textBetween(from, to).length > 0
            }
          >
            <RichTextToolbar editor={editor} />
          </BubbleMenu>
        )}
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
