import {
  IPC,
  type UpdateApplyMode,
  type UpdateSnapshot,
  type UpdateStatus,
} from "@fm-notes/platform";
import { app, BrowserWindow, ipcMain, shell } from "electron";
// electron-updater es CommonJS y define `autoUpdater` con un getter que Node no expone como export con nombre.
import electronUpdater from "electron-updater";

const { autoUpdater } = electronUpdater;

const CHECK_INTERVAL_MS = 60 * 60 * 1000;
/** macOS no instala actualizaciones de apps sin firmar: allí se ofrece la descarga manual. */
const MANUAL_DOWNLOAD_URL = "https://github.com/fabmnt/fm-notes/releases/latest";

/**
 * Busca versiones nuevas en las releases de GitHub (ver `publish` en electron-builder.yml)
 * al arrancar y cada hora, las descarga en segundo plano y las instala al reiniciar o al salir.
 * El renderer recibe cada cambio por `IPC.updateSnapshot`.
 */
export function setupAutoUpdates() {
  const applyMode: UpdateApplyMode = process.platform === "darwin" ? "download" : "restart";
  const canInstall = applyMode === "restart";
  autoUpdater.autoDownload = canInstall;
  autoUpdater.autoInstallOnAppQuit = canInstall;

  const isActive = autoUpdater.isUpdaterActive();
  let snapshot: UpdateSnapshot = {
    currentVersion: app.getVersion(),
    status: isActive ? { state: "idle" } : { state: "unsupported" },
  };

  const setStatus = (status: UpdateStatus) => {
    snapshot = { ...snapshot, status };
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send(IPC.updateSnapshot, snapshot);
    }
  };

  autoUpdater.on("checking-for-update", () => setStatus({ state: "checking" }));
  autoUpdater.on("update-not-available", () => setStatus({ state: "up-to-date" }));
  autoUpdater.on("update-available", ({ version }) =>
    setStatus(canInstall ? { state: "downloading", percent: 0 } : readyStatus(version)),
  );
  autoUpdater.on("download-progress", ({ percent }) =>
    setStatus({ state: "downloading", percent: Math.round(percent) }),
  );
  autoUpdater.on("update-downloaded", ({ version }) => setStatus(readyStatus(version)));
  autoUpdater.on("error", (error) => setStatus({ state: "error", message: error.message }));

  function readyStatus(version: string): UpdateStatus {
    return { state: "ready", version, applyMode };
  }

  async function check() {
    const { state } = snapshot.status;
    const isBusyOrDone = state === "checking" || state === "downloading" || state === "ready";
    if (!isActive || isBusyOrDone) return;
    try {
      await autoUpdater.checkForUpdates();
    } catch {
      // El evento "error" ya lo refleja en el snapshot.
    }
  }

  async function apply() {
    if (snapshot.status.state !== "ready") return;
    if (!canInstall) return shell.openExternal(MANUAL_DOWNLOAD_URL);
    // El renderer ya esperó a sus guardados o el usuario aceptó perderlos. Sin esto, el
    // `beforeunload` de Convex cancela el cierre en silencio y la actualización no se instala.
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.on("will-prevent-unload", (event) => event.preventDefault());
    }
    autoUpdater.quitAndInstall(true, true);
  }

  ipcMain.handle(IPC.updateGetSnapshot, () => snapshot);
  ipcMain.handle(IPC.updateCheck, () => check());
  ipcMain.handle(IPC.updateApply, () => apply());

  void check();
  setInterval(check, CHECK_INTERVAL_MS);
}
