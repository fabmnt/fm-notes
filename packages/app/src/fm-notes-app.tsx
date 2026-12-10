import { ElementsHostProvider } from "@fm-notes/elements";
import type { Platform } from "@fm-notes/platform";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { useEffect, useMemo } from "react";
import { createBrowserRouter, createHashRouter, RouterProvider } from "react-router";
import { settlePendingWrites } from "./data/pending-writes";
import { uploadFile } from "./data/upload";
import { PlatformProvider } from "./providers/platform";
import { ThemeProvider } from "./providers/theme";
import { routes } from "./routes";

export interface FmNotesAppProps {
  platform: Platform;
  /** URL del despliegue de Convex. Web y escritorio apuntan al mismo → mismos datos en vivo. */
  convexUrl: string;
  /** `browser` para la web servida; `hash` para Electron (file://). */
  history?: "browser" | "hash";
}

/** Punto de montaje único del núcleo. Web y escritorio solo aportan `platform` y la URL. */
export function FmNotesApp({ platform, convexUrl, history = "browser" }: FmNotesAppProps) {
  const convex = useMemo(() => new ConvexReactClient(convexUrl), [convexUrl]);
  const router = useMemo(
    () => (history === "hash" ? createHashRouter(routes) : createBrowserRouter(routes)),
    [history],
  );
  const host = useMemo(
    () => ({ platform, uploadFile: (file: Blob) => uploadFile(convex, file) }),
    [platform, convex],
  );

  // Recargar o reiniciar para actualizar espera a que se guarde lo pendiente.
  useEffect(
    () => platform.leaveGuard.register(() => settlePendingWrites(convex)),
    [platform, convex],
  );

  return (
    <ThemeProvider>
      <ConvexProvider client={convex}>
        <PlatformProvider platform={platform}>
          <ElementsHostProvider value={host}>
            <RouterProvider router={router} />
          </ElementsHostProvider>
        </PlatformProvider>
      </ConvexProvider>
    </ThemeProvider>
  );
}
