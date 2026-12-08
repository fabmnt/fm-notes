import type { AppUpdater, DesktopBridge, Platform } from "./index";
import { createUpdateStore } from "./updates";

export function createDesktopPlatform(bridge: DesktopBridge): Platform {
  return {
    kind: "desktop",
    webEmbed: "webview",
    openExternal: (url) => bridge.openExternal(url),
    updates: createDesktopUpdater(bridge.updates),
  };
}

/** Refleja en el renderer el estado que mantiene el proceso main (electron-updater). */
function createDesktopUpdater(updates: DesktopBridge["updates"]): AppUpdater {
  const store = createUpdateStore({ currentVersion: "", status: { state: "idle" } });
  void updates.getSnapshot().then(store.set);
  updates.onSnapshot(store.set);

  return {
    getSnapshot: store.get,
    subscribe: store.subscribe,
    check: () => updates.check(),
    apply: () => updates.apply(),
  };
}
