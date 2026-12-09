import type { PayloadOf } from "../models/element";

/**
 * Imágenes dentro del texto enriquecido (JSON de ProseMirror/TipTap).
 * El nodo guarda solo el id del archivo en el storage de Convex; la URL la
 * resuelve el servidor al leer, así el documento no depende de URLs firmadas.
 */
export const IMAGE_NODE = "image";

export interface ImageNodeAttrs {
  storageId: string;
  alt: string;
}

interface RichNode {
  type?: unknown;
  attrs?: { storageId?: unknown } | null;
  content?: unknown;
}

const isNode = (value: unknown): value is RichNode => typeof value === "object" && value !== null;

/** Ids de storage de todas las imágenes del documento, sin duplicados y en orden. */
export function imageStorageIds(doc: unknown): string[] {
  const ids = new Set<string>();
  const visit = (node: unknown) => {
    if (!isNode(node)) return;
    const storageId = node.attrs?.storageId;
    if (node.type === IMAGE_NODE && typeof storageId === "string" && storageId) {
      ids.add(storageId);
    }
    if (Array.isArray(node.content)) for (const child of node.content) visit(child);
  };
  visit(doc);
  return [...ids];
}

/** Un texto enriquecido tiene contenido si tiene texto o al menos una imagen. */
export const hasRichContent = (doc: unknown, plain: string): boolean =>
  plain.trim().length > 0 || imageStorageIds(doc).length > 0;

export const imageNode = (attrs: ImageNodeAttrs) => ({ type: IMAGE_NODE, attrs });

/** Convierte un elemento multimedia de imagen (formato antiguo) en texto con la imagen y su pie. */
export function textPayloadFromImageMedia(media: PayloadOf<"media">): PayloadOf<"text"> {
  const caption = media.caption.trim();
  const content: unknown[] = [imageNode({ storageId: media.storageId, alt: caption })];
  if (caption) content.push({ type: "paragraph", content: [{ type: "text", text: caption }] });
  return { kind: "text", doc: { type: "doc", content }, plain: caption };
}
