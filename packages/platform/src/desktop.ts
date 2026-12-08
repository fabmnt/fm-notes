import type { DesktopBridge, Platform } from "./index";

export function createDesktopPlatform(bridge: DesktopBridge): Platform {
  return {
    kind: "desktop",
    webEmbed: "webview",
    openExternal: (url) => bridge.openExternal(url),
  };
}
