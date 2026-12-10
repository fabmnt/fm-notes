import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { IPC, type UpdateSnapshot, type UpdateStatus } from "@fm-notes/platform";
import { app, BrowserWindow, ipcMain, autoUpdater as nativeAutoUpdater } from "electron";
// electron-updater es CommonJS y define `autoUpdater` con un getter que Node no expone como export con nombre.
import electronUpdater from "electron-updater";

const { autoUpdater } = electronUpdater;

const CHECK_INTERVAL_MS = 60 * 60 * 1000;
const LINUX_PACKAGE_TYPES = new Set(["deb", "rpm", "pacman"]);

/**
 * En Linux, los updaters de paquetes (`deb`, `rpm`, `pacman`) relanzan con `app.relaunch()`,
 * que en Electron fija `PR_SET_NO_NEW_PRIVS` (`NoNewPrivs: 1`) e impide que `pkexec`
 * eleve privilegios en la siguiente actualización.
 */
function isLinuxPackageInstall(): boolean {
  if (process.platform !== "linux" || !app.isPackaged) return false;
  try {
    const packageType = readFileSync(join(process.resourcesPath, "package-type"), "utf8").trim();
    return LINUX_PACKAGE_TYPES.has(packageType);
  } catch {
    return false;
  }
}

function relaunchWithoutNoNewPrivs() {
  const child = spawn(process.execPath, process.argv.slice(1), {
    detached: true,
    stdio: "ignore",
  });
  child.on("error", () => {
    // Si falla el relanzamiento al salir, no bloquear el cierre.
  });
  child.unref();
}

/**
 * Busca versiones nuevas en las releases de GitHub (ver `publish` en electron-builder.yml)
 * al arrancar y cada hora, las descarga en segundo plano y las instala al reiniciar o al salir.
 * El renderer recibe cada cambio por `IPC.updateSnapshot`.
 */
export function setupAutoUpdates() {
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  const isActive = autoUpdater.isUpdaterActive();
  const usesLinuxPackageUpdater = isLinuxPackageInstall();
  let snapshot: UpdateSnapshot = {
    currentVersion: app.getVersion(),
    status: isActive ? { state: "idle" } : { state: "unsupported" },
  };
  let isInstalling = false;
  let relaunchOnQuit = false;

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
      relaunchOnQuit = false;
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
    if (relaunchOnQuit) {
      relaunchOnQuit = false;
      app.once("quit", relaunchWithoutNoNewPrivs);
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
    relaunchOnQuit = usesLinuxPackageUpdater;
    autoUpdater.quitAndInstall(true, !usesLinuxPackageUpdater);
  }

  ipcMain.handle(IPC.updateGetSnapshot, () => snapshot);
  ipcMain.handle(IPC.updateCheck, () => check());
  ipcMain.handle(IPC.updateApply, () => apply());

  void check();
  setInterval(check, CHECK_INTERVAL_MS);
}
