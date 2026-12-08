import type { Platform } from "./index";

export function createWebPlatform(): Platform {
  return {
    kind: "web",
    webEmbed: "iframe",
    async openExternal(url) {
      window.open(url, "_blank", "noopener,noreferrer");
    },
  };
}
