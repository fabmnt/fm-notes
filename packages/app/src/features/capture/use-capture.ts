import { api, type Id } from "@fm-notes/backend";
import { emptyPayload, payloadFromRichText, payloadFromText } from "@fm-notes/core";
import { useMutation } from "convex/react";
import { useCreateElement } from "../../data/mutations";

/** Casos de uso de captura: convierten texto enriquecido, archivos o grabaciones en elementos. */
export function useCapture(noteId: Id<"notes">) {
  const create = useCreateElement();
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);

  /** Sube el binario al storage de Convex y devuelve su id. */
  const upload = async (data: Blob): Promise<Id<"_storage">> => {
    const url = await generateUploadUrl();
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": data.type || "application/octet-stream" },
      body: data,
    });
    if (!res.ok) throw new Error(`Subida fallida (${res.status})`);
    const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
    return storageId;
  };

  return {
    /** Texto plano: si es una URL se guarda como enlace (el servidor trae la miniatura). */
    text(raw: string) {
      if (!raw.trim()) return;
      return create({ noteId, payload: payloadFromText(raw) });
    },
    /** Texto enriquecido (TipTap JSON): si es únicamente una URL se guarda como enlace. */
    richText(doc: unknown, plain: string) {
      if (!plain.trim()) return;
      return create({ noteId, payload: payloadFromRichText(doc, plain) });
    },
    empty: (kind: "todo" | "table" | "drawing") =>
      create({ noteId, payload: emptyPayload[kind]() }),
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
        payload: { kind: "audio", storageId, mimeType: blob.type, durationMs, transcript: null },
      });
    },
  };
}
