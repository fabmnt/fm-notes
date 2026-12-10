import { EventEmitter } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { UpdateSnapshot } from "@fm-notes/platform";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type AutoUpdaterLike,
  createUpdaterController,
  createUpdaterFileLogger,
  hasProcessNoNewPrivs,
  isLinuxPackageInstall,
  type NativeAutoUpdaterLike,
  NO_NEW_PRIVS_INSTALL_ERROR,
  parseNoNewPrivs,
} from "./updater-controller";

class FakeAutoUpdater extends EventEmitter implements AutoUpdaterLike {
  autoDownload = false;
  autoInstallOnAppQuit = false;
  active = true;
  checkForUpdates = vi.fn(async () => {});
  quitAndInstall = vi.fn();

  isUpdaterActive() {
    return this.active;
  }
}

class FakeNativeAutoUpdater extends EventEmitter implements NativeAutoUpdaterLike {}

function setupController({
  usesLinuxPackageUpdater = true,
  hasNoNewPrivs = false,
}: {
  usesLinuxPackageUpdater?: boolean;
  hasNoNewPrivs?: boolean;
} = {}) {
  const autoUpdater = new FakeAutoUpdater();
  const nativeAutoUpdater = new FakeNativeAutoUpdater();
  const snapshots: UpdateSnapshot[] = [];
  const quitListeners: Array<() => void> = [];
  const onBeforeQuitForUpdate = vi.fn();
  const quit = vi.fn();
  const relaunch = vi.fn();
  const logger = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  };

  const controller = createUpdaterController({
    autoUpdater,
    nativeAutoUpdater,
    currentVersion: "0.2.9",
    usesLinuxPackageUpdater,
    hasNoNewPrivs: () => hasNoNewPrivs,
    onSnapshot: (snapshot) => snapshots.push(snapshot),
    onBeforeQuitForUpdate,
    onQuit: (listener) => quitListeners.push(listener),
    quit,
    relaunch,
    logger,
  });

  return {
    controller,
    autoUpdater,
    nativeAutoUpdater,
    snapshots,
    quitListeners,
    onBeforeQuitForUpdate,
    quit,
    relaunch,
    logger,
  };
}

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe("parseNoNewPrivs y hasProcessNoNewPrivs", () => {
  it("detecta NoNewPrivs activo en /proc/self/status", () => {
    expect(parseNoNewPrivs("Name:\tfm-notes\nNoNewPrivs:\t1\nSeccomp:\t0\n")).toBe(true);
    expect(parseNoNewPrivs("Name:\tfm-notes\nNoNewPrivs:\t0\nSeccomp:\t0\n")).toBe(false);
    expect(parseNoNewPrivs("Name:\tfm-notes\n")).toBe(false);
  });

  it("solo consulta /proc/self/status en Linux", () => {
    const readStatus = vi.fn(() => "NoNewPrivs:\t1\n");
    expect(hasProcessNoNewPrivs("win32", readStatus)).toBe(false);
    expect(readStatus).not.toHaveBeenCalled();

    expect(hasProcessNoNewPrivs("linux", readStatus)).toBe(true);
    expect(readStatus).toHaveBeenCalledOnce();
  });
});

describe("isLinuxPackageInstall", () => {
  it("detecta paquetes deb, rpm y pacman en Linux empaquetado", () => {
    for (const pkg of ["deb", "rpm", "pacman"]) {
      expect(
        isLinuxPackageInstall({
          platform: "linux",
          isPackaged: true,
          resourcesPath: "/opt/FM Notes/resources",
          readFile: () => `${pkg}\n`,
        }),
      ).toBe(true);
    }
  });

  it("devuelve false en AppImage (sin package-type), desarrollo o Windows", () => {
    expect(
      isLinuxPackageInstall({
        platform: "linux",
        isPackaged: true,
        resourcesPath: "/tmp/appimage/resources",
        readFile: () => {
          throw new Error("ENOENT");
        },
      }),
    ).toBe(false);
    expect(
      isLinuxPackageInstall({
        platform: "linux",
        isPackaged: false,
        readFile: () => "deb",
      }),
    ).toBe(false);
    expect(
      isLinuxPackageInstall({
        platform: "win32",
        isPackaged: true,
        readFile: () => "deb",
      }),
    ).toBe(false);
  });
});

describe("createUpdaterFileLogger", () => {
  it("escribe entradas con timestamp y rota updater.log al superar el tamaño máximo", () => {
    const logsDir = mkdtempSync(join(tmpdir(), "fm-notes-updater-log-"));
    tempDirs.push(logsDir);

    const logger = createUpdaterFileLogger(logsDir, { maxBytes: 80 });
    logger.info("primera entrada suficientemente larga para superar el límite configurado");
    logger.error(new Error("fallo de prueba"));

    const backup = readFileSync(join(logsDir, "updater.log.1"), "utf8");
    const current = readFileSync(join(logsDir, "updater.log"), "utf8");
    expect(backup).toContain("[INFO] primera entrada");
    expect(current).toContain("[ERROR] Error: fallo de prueba");
  });
});

describe("createUpdaterController", () => {
  it("en Linux .deb evita app.relaunch() y relanza al salir tras before-quit-for-update", async () => {
    const {
      controller,
      autoUpdater,
      nativeAutoUpdater,
      quitListeners,
      onBeforeQuitForUpdate,
      relaunch,
    } = setupController({ usesLinuxPackageUpdater: true });

    autoUpdater.emit("update-downloaded", { version: "0.2.10" });
    await controller.apply();

    expect(autoUpdater.quitAndInstall).toHaveBeenCalledWith(true, false);
    expect(quitListeners).toHaveLength(0);

    nativeAutoUpdater.emit("before-quit-for-update");
    expect(onBeforeQuitForUpdate).toHaveBeenCalledOnce();
    expect(quitListeners).toHaveLength(1);
    expect(relaunch).not.toHaveBeenCalled();

    quitListeners[0]?.();
    expect(relaunch).toHaveBeenCalledOnce();
  });

  it("en Linux .deb limpia el relanzamiento y permite reintentar si falla doInstall", async () => {
    const { controller, autoUpdater, nativeAutoUpdater, quitListeners, relaunch } = setupController(
      { usesLinuxPackageUpdater: true },
    );

    autoUpdater.emit("update-downloaded", { version: "0.2.10" });
    await controller.apply();
    autoUpdater.emit("error", new Error("Command pkexec exited with code 126"));

    expect(controller.getSnapshot().status).toEqual({
      state: "ready",
      version: "0.2.10",
      applyMode: "restart",
      installError: "Command pkexec exited with code 126",
    });

    nativeAutoUpdater.emit("before-quit-for-update");
    expect(quitListeners).toHaveLength(0);
    expect(relaunch).not.toHaveBeenCalled();

    // Se puede volver a intentar tras el error.
    await controller.apply();
    expect(autoUpdater.quitAndInstall).toHaveBeenCalledTimes(2);
  });

  it("en Linux .deb desactiva autoInstallOnAppQuit y pide cierre manual si NoNewPrivs está activo", async () => {
    const {
      controller,
      autoUpdater,
      onBeforeQuitForUpdate,
      quit,
      quitListeners,
      relaunch,
      logger,
    } = setupController({
      usesLinuxPackageUpdater: true,
      hasNoNewPrivs: true,
    });

    expect(autoUpdater.autoInstallOnAppQuit).toBe(false);

    autoUpdater.emit("update-downloaded", { version: "0.2.10" });
    expect(controller.getSnapshot().status).toEqual({
      state: "ready",
      version: "0.2.10",
      applyMode: "manual-restart",
    });

    await controller.apply();
    // Una segunda llamada concurrente mientras cierra debe ser idempotente.
    await controller.apply();

    expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled();
    expect(autoUpdater.autoInstallOnAppQuit).toBe(false);
    expect(logger.warn).toHaveBeenCalledTimes(2);
    expect(logger.warn).toHaveBeenCalledWith(NO_NEW_PRIVS_INSTALL_ERROR);
    expect(onBeforeQuitForUpdate).toHaveBeenCalledOnce();
    expect(quit).toHaveBeenCalledOnce();
    expect(quitListeners).toHaveLength(0);
    expect(relaunch).not.toHaveBeenCalled();
  });

  it("en AppImage o Windows delega el relanzamiento a electron-updater", async () => {
    const { controller, autoUpdater, nativeAutoUpdater, quitListeners } = setupController({
      usesLinuxPackageUpdater: false,
      hasNoNewPrivs: true,
    });

    expect(autoUpdater.autoInstallOnAppQuit).toBe(true);

    autoUpdater.emit("update-downloaded", { version: "0.2.10" });
    expect(controller.getSnapshot().status).toEqual({
      state: "ready",
      version: "0.2.10",
      applyMode: "restart",
    });
    await controller.apply();

    expect(autoUpdater.quitAndInstall).toHaveBeenCalledWith(true, true);
    nativeAutoUpdater.emit("before-quit-for-update");
    expect(quitListeners).toHaveLength(0);
  });
});
