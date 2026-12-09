import { api, type Id } from "@fm-notes/backend";
import type { ConvexReactClient } from "convex/react";

/** Sube un binario al storage de Convex y devuelve su id. Lanza si la subida falla. */
export async function uploadFile(convex: ConvexReactClient, data: Blob): Promise<Id<"_storage">> {
  const url = await convex.mutation(api.files.generateUploadUrl, {});
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": data.type || "application/octet-stream" },
    body: data,
  });
  if (!res.ok) throw new Error(`Subida fallida (${res.status})`);
  const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
  return storageId;
}
