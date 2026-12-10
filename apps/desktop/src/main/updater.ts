import { IPC, type UpdateSnapshot, type UpdateStatus } from "@fm-notes/platform";
import { app, BrowserWindow, ipcMain, autoUpdater as nativeAutoUpdater } from "electron";
// electron-updater es CommonJS y define `autoUpdater` con un getter que Node no expone como export con nombre.
import electronUpdater from "electron-updater";

const { autoUpdater } = electronUpdater;

const CHECK_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Busca versiones nuevas en las releases de GitHub (ver `publish` en electron-builder.yml)
 * al arrancar y cada hora, las descarga en segundo plano y las instala al reiniciar o al salir.
 * El renderer recibe cada cambio por `IPC.updateSnapshot`.
 */
export function setupAutoUpdates() {
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  const isActive = autoUpdater.isUpdaterActive();
  let snapshot: UpdateSnapshot = {
    currentVersion: app.getVersion(),
    status: isActive ? { state: "idle" } : { state: "unsupported" },
  };
  let isInstalling = false;

  const setStatus = (status: UpdateStatus) => {
    snapshot = { ...snapshot, status };
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send(IPC.updateSnapshot, snapshot);
    }
  };

  autoUpdater.on("checking-for-update", () => setStatus({ state: "checking" }));
  autoUpdater.on("update-not-available", () => setStatus({ state: "up-to-date" }));
  autoUpdater.on("update-available", () => setStatus({ state: "downloading", percent: 0 }));
  autoUpdater.on("download-progress", ({ percent }) =>
    setStatus({ state: "downloading", percent: Math.round(percent) }),
  );
  autoUpdater.on("update-downloaded", ({ version }) =>
    setStatus({ state: "ready", version, applyMode: "restart" }),
  );
  autoUpdater.on("error", (error) => {
    const { status } = snapshot;
    if (isInstalling && status.state === "ready") {
      isInstalling = false;
      setStatus({ ...status, installError: error.message });
      return;
    }
    setStatus({ state: "error", message: error.message });
  });

  nativeAutoUpdater.on("before-quit-for-update", () => {
    // El renderer ya esperó a los guardados o el usuario aceptó descartarlos.
    // Convex puede bloquear el cierre con beforeunload incluso después de esa confirmación.
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.once("will-prevent-unload", (event) => event.preventDefault());
    }
  });

  async function check() {
    const { status } = snapshot;
    const isBusyOrDone =
      status.state === "checking" ||
      status.state === "downloading" ||
      (status.state === "ready" && status.installError === undefined);
    if (!isActive || isInstalling || isBusyOrDone) return;
    try {
      await autoUpdater.checkForUpdates();
    } catch {
      // El evento "error" ya lo refleja en el snapshot.
    }
  }

  async function apply() {
    if (isInstalling || snapshot.status.state !== "ready") return;
    isInstalling = true;
    autoUpdater.quitAndInstall(true, true);
  }

  ipcMain.handle(IPC.updateGetSnapshot, () => snapshot);
  ipcMain.handle(IPC.updateCheck, () => check());
  ipcMain.handle(IPC.updateApply, () => apply());

  void check();
  setInterval(check, CHECK_INTERVAL_MS);
}
