import type { Platform } from "@fm-notes/platform";
import { createContext, type ReactNode, useContext } from "react";

/** Servicios que los elementos necesitan del host (app web o escritorio). */
export interface ElementsHost {
  platform: Platform;
  /** Sube un archivo al storage del backend y devuelve su id. Falla si la subida no se completa. */
  uploadFile: (file: Blob) => Promise<string>;
}

const Ctx = createContext<ElementsHost | null>(null);

export function ElementsHostProvider({
  value,
  children,
}: {
  value: ElementsHost;
  children: ReactNode;
}) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useElementsHost(): ElementsHost {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("ElementsHostProvider no está montado");
  return ctx;
}
