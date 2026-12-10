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
  text?: unknown;
  attrs?: { storageId?: unknown } | null;
  content?: unknown;
}

const isNode = (value: unknown): value is RichNode => typeof value === "object" && value !== null;

const isEmptyParagraph = (node: unknown): boolean => {
  if (!isNode(node) || node.type !== "paragraph") return false;
  if (!Array.isArray(node.content) || node.content.length === 0) return true;
  return node.content.every((child) => {
    if (!isNode(child)) return false;
    if (child.type === "hardBreak") return true;
    return child.type === "text" && typeof child.text === "string" && child.text.trim() === "";
  });
};

const trimTrailingHardBreaks = (node: unknown): unknown => {
  if (!isNode(node) || node.type !== "paragraph" || !Array.isArray(node.content)) return node;
  let end = node.content.length;
  while (end > 0) {
    const child = node.content[end - 1];
    if (
      isNode(child) &&
      (child.type === "hardBreak" ||
        (child.type === "text" && typeof child.text === "string" && child.text.trim() === ""))
    ) {
      end--;
    } else {
      break;
    }
  }
  if (end === node.content.length) return node;
  return { ...node, content: node.content.slice(0, end) };
};

/**
 * Elimina párrafos vacíos al principio o al final y saltos de línea sobrantes al cierre
 * para que las tarjetas de texto mantengan un relleno vertical uniforme.
 */
export function trimRichTextDoc(doc: unknown): unknown {
  if (!isNode(doc) || doc.type !== "doc" || !Array.isArray(doc.content)) return doc;
  let start = 0;
  let end = doc.content.length;
  while (start < end && isEmptyParagraph(doc.content[start])) start++;
  while (end > start && isEmptyParagraph(doc.content[end - 1])) end--;
  if (start >= end) return doc;
  const sliced = doc.content.slice(start, end);
  const lastIndex = sliced.length - 1;
  const trimmedLast = trimTrailingHardBreaks(sliced[lastIndex]);
  if (start === 0 && end === doc.content.length && trimmedLast === sliced[lastIndex]) return doc;
  sliced[lastIndex] = trimmedLast;
  return { ...doc, content: sliced };
}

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
