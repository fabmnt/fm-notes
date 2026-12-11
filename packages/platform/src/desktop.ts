import { createBrowserAudioCapture } from "./audio-capture";
import type { AppUpdater, DesktopBridge, Platform } from "./index";
import { createLeaveGuard, type LeaveGuard } from "./leave-guard";
import { createUpdateStore } from "./updates";

export function createDesktopPlatform(bridge: DesktopBridge): Platform {
  const leaveGuard = createLeaveGuard();
  return {
    kind: "desktop",
    webEmbed: "webview",
    openExternal: (url) => bridge.openExternal(url),
    updates: createDesktopUpdater(bridge.updates, leaveGuard),
    leaveGuard,
    // Electron resuelve getDisplayMedia con loopback desde el proceso main sin selector de pantalla.
    audioCapture: createBrowserAudioCapture({ supportsSystemAudio: true }),
  };
}

/** Refleja en el renderer el estado que mantiene el proceso main (electron-updater). */
function createDesktopUpdater(
  updates: DesktopBridge["updates"],
  leaveGuard: LeaveGuard,
): AppUpdater {
  const store = createUpdateStore({ currentVersion: "", status: { state: "idle" } });
  void updates.getSnapshot().then(store.set);
  updates.onSnapshot(store.set);

  return {
    getSnapshot: store.get,
    subscribe: store.subscribe,
    check: () => updates.check(),
    async apply({ discardUnsavedChanges = false } = {}) {
      if (store.get().status.state !== "ready") return "not-ready";

      const isSettled = await leaveGuard.settle();
      // Electron no muestra el aviso `beforeunload`: si quedan cambios, pregunta la UI.
      if (!isSettled && !discardUnsavedChanges) return "unsaved-changes";

      await updates.apply();
      return "applied";
    },
  };
}
