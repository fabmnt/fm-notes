import { createId } from "../models/common";
import type { PayloadOf } from "../models/element";
import { imageStorageIds, trimRichTextDoc } from "./rich-text";

/** Payloads iniciales por tipo, usados al crear un elemento desde la barra de captura. */
export const emptyPayload = {
  text: (plain = ""): PayloadOf<"text"> => ({
    kind: "text",
    plain,
    doc: plain
      ? {
          type: "doc",
          content: plain.split("\n").map((line) => ({
            type: "paragraph",
            content: line ? [{ type: "text", text: line }] : [],
          })),
        }
      : null,
  }),
  todo: (): PayloadOf<"todo"> => ({ kind: "todo", items: [] }),
  table: (): PayloadOf<"table"> => {
    const c1 = createId("col");
    const c2 = createId("col");
    return {
      kind: "table",
      columns: [
        { id: c1, name: "Columna 1" },
        { id: c2, name: "Columna 2" },
      ],
      rows: [{ id: createId("row"), cells: { [c1]: "", [c2]: "" } }],
    };
  },
  drawing: (): PayloadOf<"drawing"> => ({ kind: "drawing", scene: null }),
  link: (url: string): PayloadOf<"link"> => ({
    kind: "link",
    url,
    title: null,
    description: null,
    siteName: null,
    imageUrl: null,
    faviconUrl: null,
    fetchedAt: null,
  }),
} as const;

const URL_RE = /^https?:\/\/\S+$/i;

/** Texto libre → enlace si es una URL, texto en otro caso. */
export const payloadFromText = (raw: string): PayloadOf<"text"> | PayloadOf<"link"> => {
  const value = raw.trim();
  return URL_RE.test(value) ? emptyPayload.link(value) : emptyPayload.text(value);
};

/**
 * Texto enriquecido (TipTap) → enlace si es únicamente una URL sin imágenes,
 * texto enriquecido (con sus imágenes) en otro caso.
 */
export const payloadFromRichText = (
  doc: unknown,
  plain: string,
): PayloadOf<"text"> | PayloadOf<"link"> => {
  const value = plain.trim();
  const isOnlyUrl = URL_RE.test(value) && imageStorageIds(doc).length === 0;
  return isOnlyUrl
    ? emptyPayload.link(value)
    : { kind: "text", doc: trimRichTextDoc(doc), plain: value };
};
