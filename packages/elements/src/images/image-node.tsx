import { IMAGE_NODE, type ImageNodeAttrs, imageNode } from "@fm-notes/core";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import {
  type Editor,
  mergeAttributes,
  Node,
  NodeViewWrapper,
  type ReactNodeViewProps,
  ReactNodeViewRenderer,
} from "@tiptap/react";
import { useEffect, useState } from "react";
import { ImageFrame } from "./image-frame";
import { rememberLocalImage, useImageUrl } from "./image-urls";

/**
 * Imagen como bloque del texto enriquecido: puede tener texto arriba y abajo.
 * Solo guarda el id de storage; la URL se resuelve con `useImageUrl`.
 */
export const ImageNode = Node.create({
  name: IMAGE_NODE,
  group: "block",
  atom: true,
  draggable: false,
  selectable: true,

  addAttributes() {
    return {
      storageId: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-storage-id"),
        renderHTML: (attrs) => ({ "data-storage-id": attrs.storageId }),
      },
      alt: { default: "" },
    };
  },

  parseHTML: () => [{ tag: "img[data-storage-id]" }],

  renderHTML({ HTMLAttributes }) {
    return ["img", mergeAttributes(HTMLAttributes)];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageNodeView);
  },
});

function ImageNodeView({ node, selected, editor }: ReactNodeViewProps) {
  const { storageId, alt } = node.attrs as Partial<ImageNodeAttrs>;
  const src = useImageUrl(storageId ?? null);
  const [editorFocused, setEditorFocused] = useState(() => editor.isFocused);

  useEffect(() => {
    const onFocus = () => setEditorFocused(true);
    const onBlur = () => setEditorFocused(false);
    setEditorFocused(editor.isFocused);
    editor.on("focus", onFocus);
    editor.on("blur", onBlur);
    return () => {
      editor.off("focus", onFocus);
      editor.off("blur", onBlur);
    };
  }, [editor]);

  return (
    <NodeViewWrapper className="not-prose my-3">
      <ImageFrame src={src} alt={alt ?? ""} selected={selected && editorFocused} />
    </NodeViewWrapper>
  );
}

const isImage = (file: File) => file.type.startsWith("image/");

/** Separa las imágenes (van dentro del texto) del resto de archivos (cada uno es su elemento). */
export function splitImageFiles(files: Iterable<File>) {
  const all = [...files];
  return { images: all.filter(isImage), others: all.filter((f) => !isImage(f)) };
}

/**
 * Sube cada imagen y la inserta como bloque en la posición actual del cursor.
 * Las subidas corren en paralelo y se insertan en el orden de los archivos.
 */
export async function insertImageFiles(
  editor: Editor,
  images: File[],
  upload: (file: Blob) => Promise<string>,
) {
  const storageIds = await Promise.all(images.map((file) => upload(file)));
  if (editor.isDestroyed) return;
  storageIds.forEach((storageId, i) => {
    const file = images[i];
    if (file) rememberLocalImage(storageId, file);
  });
  editor
    .chain()
    .focus()
    .insertContent(storageIds.map((storageId) => imageNode({ storageId, alt: "" })))
    .command(({ tr, state }) => {
      // Tras insertar, la imagen queda seleccionada entera y lo que se teclee la sustituiría:
      // el cursor pasa al párrafo de debajo (creándolo si no hay) para seguir escribiendo.
      if (!(tr.selection instanceof NodeSelection)) return true;
      const after = tr.selection.to;
      if (tr.doc.nodeAt(after)?.isTextblock !== true) {
        const paragraph = state.schema.nodes.paragraph;
        if (paragraph) tr.insert(after, paragraph.create());
      }
      tr.setSelection(TextSelection.create(tr.doc, after + 1));
      return true;
    })
    .run();
  resyncDomCaret(editor);
}

/**
 * La vista React de la imagen se monta después de que ProseMirror coloque el cursor y Chrome
 * se queda con una selección obsoleta: ve el cursor pero ignora lo que se teclea. Volver a
 * fijar la selección del DOM tras el render lo corrige.
 */
function resyncDomCaret(editor: Editor) {
  requestAnimationFrame(() => {
    if (editor.isDestroyed || !editor.isFocused) return;
    const { node, offset } = editor.view.domAtPos(editor.state.selection.from);
    window.getSelection()?.collapse(node, offset);
  });
}
