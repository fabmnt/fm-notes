import { describe, expect, it } from "vitest";
import { payloadFromRichText } from "./payloads";
import { hasRichContent, imageNode, imageStorageIds, textPayloadFromImageMedia } from "./rich-text";

const paragraph = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
const docWith = (...content: unknown[]) => ({ type: "doc", content });

describe("imágenes en texto enriquecido", () => {
  it("encuentra imágenes anidadas, sin duplicados y en orden", () => {
    const doc = docWith(
      paragraph("arriba"),
      imageNode({ storageId: "s1", alt: "" }),
      { type: "blockquote", content: [imageNode({ storageId: "s2", alt: "" })] },
      imageNode({ storageId: "s1", alt: "" }),
    );
    expect(imageStorageIds(doc)).toEqual(["s1", "s2"]);
  });

  it("ignora documentos vacíos, nulos o con nodos de imagen inválidos", () => {
    expect(imageStorageIds(null)).toEqual([]);
    expect(imageStorageIds(undefined)).toEqual([]);
    expect(imageStorageIds("texto")).toEqual([]);
    expect(imageStorageIds(docWith())).toEqual([]);
    expect(
      imageStorageIds(
        docWith(
          { type: "image", attrs: { storageId: "" } },
          { type: "image", attrs: null },
          { type: "image", attrs: { storageId: 42 } },
          { type: "paragraph", attrs: { storageId: "no-es-imagen" } },
        ),
      ),
    ).toEqual([]);
  });

  it("un texto con solo una imagen tiene contenido; uno vacío no", () => {
    expect(hasRichContent(docWith(imageNode({ storageId: "s1", alt: "" })), "")).toBe(true);
    expect(hasRichContent(docWith(paragraph("hola")), "hola")).toBe(true);
    expect(hasRichContent(docWith({ type: "paragraph" }), "   ")).toBe(false);
    expect(hasRichContent(null, "")).toBe(false);
  });

  it("una URL acompañada de una imagen se guarda como texto, no como enlace", () => {
    const url = "https://convex.dev";
    const withImage = docWith(paragraph(url), imageNode({ storageId: "s1", alt: "" }));
    expect(payloadFromRichText(withImage, url)).toEqual({
      kind: "text",
      doc: withImage,
      plain: url,
    });
    expect(payloadFromRichText(docWith(paragraph(url)), url).kind).toBe("link");
  });

  it("convierte un elemento multimedia de imagen en texto con imagen y pie", () => {
    const media = {
      kind: "media" as const,
      storageId: "s1" as never,
      mimeType: "image/png",
      fileName: "a.png",
      size: 10,
      caption: " Pie ",
    };
    expect(textPayloadFromImageMedia(media)).toEqual({
      kind: "text",
      plain: "Pie",
      doc: docWith(imageNode({ storageId: "s1", alt: "Pie" }), paragraph("Pie")),
    });
    expect(textPayloadFromImageMedia({ ...media, caption: "" })).toEqual({
      kind: "text",
      plain: "",
      doc: docWith(imageNode({ storageId: "s1", alt: "" })),
    });
  });
});
