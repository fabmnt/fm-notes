import { createContext, type ReactNode, useContext } from "react";

/**
 * URLs de las imágenes incrustadas, por id de storage.
 * - El servidor resuelve las de cada elemento (`fileUrls`) y llegan por contexto.
 * - Una imagen recién subida aún no tiene URL del servidor (el guardado va con
 *   debounce o el elemento es optimista): se muestra con una URL local del blob.
 */
const localUrls = new Map<string, string>();

/** Recuerda el blob de una imagen recién subida para poder pintarla sin esperar al servidor. */
export function rememberLocalImage(storageId: string, blob: Blob) {
  if (!localUrls.has(storageId)) localUrls.set(storageId, URL.createObjectURL(blob));
}

const ImageUrlsCtx = createContext<Record<string, string>>({});

export function ImageUrlsProvider({
  urls,
  children,
}: {
  urls: Record<string, string>;
  children: ReactNode;
}) {
  return <ImageUrlsCtx.Provider value={urls}>{children}</ImageUrlsCtx.Provider>;
}

export function useImageUrl(storageId: string | null): string | null {
  const urls = useContext(ImageUrlsCtx);
  if (!storageId) return null;
  return urls[storageId] ?? localUrls.get(storageId) ?? null;
}
