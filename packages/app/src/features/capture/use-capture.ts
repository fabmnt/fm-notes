import type { Id } from "@fm-notes/backend";
import { emptyPayload, hasRichContent, payloadFromRichText, payloadFromText } from "@fm-notes/core";
import { useConvex } from "convex/react";
import { useCreateElement } from "../../data/mutations";
import { uploadFile } from "../../data/upload";

/**
 * Casos de uso de captura: convierten texto enriquecido (con sus imágenes), archivos o
 * grabaciones en elementos. Las imágenes no pasan por aquí: el composer las incrusta en el texto.
 */
export function useCapture(noteId: Id<"notes">) {
  const create = useCreateElement();
  const convex = useConvex();
  const upload = (data: Blob) => uploadFile(convex, data);

  return {
    /** Texto plano: si es una URL se guarda como enlace (el servidor trae la miniatura). */
    text(raw: string) {
      if (!raw.trim()) return;
      return create({ noteId, payload: payloadFromText(raw) });
    },
    /** Texto enriquecido (TipTap JSON, puede incluir imágenes): si es solo una URL se guarda como enlace. */
    richText(doc: unknown, plain: string) {
      if (!hasRichContent(doc, plain)) return;
      return create({ noteId, payload: payloadFromRichText(doc, plain) });
    },
    empty: (kind: "todo" | "table" | "drawing") =>
      create({ noteId, payload: emptyPayload[kind]() }),
    /** Archivo que no es imagen: audio o multimedia (video, documentos) en su propio elemento. */
    async file(file: File) {
      const storageId = await upload(file);
      const mimeType = file.type || "application/octet-stream";
      if (mimeType.startsWith("audio/")) {
        return create({
          noteId,
          payload: { kind: "audio", storageId, mimeType, durationMs: 0, transcript: null },
        });
      }
      return create({
        noteId,
        payload: {
          kind: "media",
          storageId,
          mimeType,
          fileName: file.name,
          size: file.size,
          caption: "",
        },
      });
    },
    async audio(blob: Blob, durationMs: number) {
      const storageId = await upload(blob);
      return create({
        noteId,
        payload: {
          kind: "audio",
          storageId,
          mimeType: blob.type || "audio/webm",
          durationMs,
          transcript: null,
        },
      });
    },
  };
}
