import { spawn } from "node:child_process";
import { IPC } from "@fm-notes/platform";
import { app, BrowserWindow, ipcMain, autoUpdater as nativeAutoUpdater } from "electron";
// electron-updater es CommonJS y define `autoUpdater` con un getter que Node no expone como export con nombre.
import electronUpdater from "electron-updater";
import {
  createUpdaterController,
  createUpdaterFileLogger,
  hasProcessNoNewPrivs,
  isLinuxPackageInstall,
  type UpdaterLogger,
} from "./updater-controller";

const { autoUpdater } = electronUpdater;

const CHECK_INTERVAL_MS = 60 * 60 * 1000;

function relaunchWithoutNoNewPrivs(logger: UpdaterLogger) {
  const child = spawn(process.execPath, process.argv.slice(1), {
    detached: true,
    stdio: "ignore",
  });
  child.on("error", (error) => {
    logger.error(error);
  });
  child.unref();
}

/**
 * Busca versiones nuevas en las releases de GitHub (ver `publish` en electron-builder.yml)
 * al arrancar y cada hora, las descarga en segundo plano y las instala al reiniciar o al salir.
 * El renderer recibe cada cambio por `IPC.updateSnapshot`.
 */
export function setupAutoUpdates() {
  const logger = createUpdaterFileLogger(app.getPath("logs"));
  autoUpdater.logger = logger;

  const controller = createUpdaterController({
    autoUpdater,
    nativeAutoUpdater,
    currentVersion: app.getVersion(),
    usesLinuxPackageUpdater: isLinuxPackageInstall({ isPackaged: app.isPackaged }),
    hasNoNewPrivs: () => hasProcessNoNewPrivs(),
    onSnapshot(snapshot) {
      for (const win of BrowserWindow.getAllWindows()) {
        win.webContents.send(IPC.updateSnapshot, snapshot);
      }
    },
    onBeforeQuitForUpdate() {
      // El renderer ya esperó a los guardados o el usuario aceptó descartarlos.
      // Convex puede bloquear el cierre con beforeunload incluso después de esa confirmación.
      for (const win of BrowserWindow.getAllWindows()) {
        win.webContents.once("will-prevent-unload", (event) => event.preventDefault());
      }
    },
    onQuit(listener) {
      app.once("quit", listener);
    },
    quit: () => app.quit(),
    relaunch: () => relaunchWithoutNoNewPrivs(logger),
    logger,
  });

  ipcMain.handle(IPC.updateGetSnapshot, () => controller.getSnapshot());
  ipcMain.handle(IPC.updateCheck, () => controller.check());
  ipcMain.handle(IPC.updateApply, () => controller.apply());

  void controller.check();
  setInterval(() => void controller.check(), CHECK_INTERVAL_MS);
}
