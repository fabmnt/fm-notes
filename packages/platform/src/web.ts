import type { Platform } from "./index";
import { createWebUpdater } from "./web-updater";

export { reloadOnStaleChunks } from "./stale-chunk-reload";

export interface WebPlatformOptions {
  /** Id de la build en ejecución; `undefined` en desarrollo desactiva las actualizaciones. */
  buildId: string | undefined;
}

export function createWebPlatform({ buildId }: WebPlatformOptions): Platform {
  return {
    kind: "web",
    webEmbed: "iframe",
    async openExternal(url) {
      window.open(url, "_blank", "noopener,noreferrer");
    },
    updates: createWebUpdater({ buildId }),
  };
}
