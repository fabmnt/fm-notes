import { api, type Id } from "@fm-notes/backend";
import { emptyPayload, payloadFromText } from "@fm-notes/core";
import { useMutation } from "convex/react";

/** Casos de uso de captura: convierten texto, archivos o grabaciones en elementos del inbox. */
export function useCapture(noteId: Id<"notes">) {
  const create = useMutation(api.elements.create);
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
    /** Texto libre: si es una URL se guarda como enlace (el servidor trae la miniatura). */
    async text(raw: string) {
      if (!raw.trim()) return;
      await create({ noteId, payload: payloadFromText(raw) });
    },
    empty: (kind: "text" | "todo" | "table" | "drawing") =>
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
      await create({
        noteId,
        payload: { kind: "audio", storageId, mimeType: blob.type, durationMs, transcript: null },
      });
    },
  };
}
