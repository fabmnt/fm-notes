import { appendFileSync, mkdirSync, readFileSync, renameSync, statSync } from "node:fs";
import { join } from "node:path";
import type { UpdateSnapshot, UpdateStatus } from "@fm-notes/platform";

const LINUX_PACKAGE_TYPES = new Set(["deb", "rpm", "pacman"]);
const DEFAULT_MAX_LOG_BYTES = 512 * 1024;

export const NO_NEW_PRIVS_INSTALL_ERROR =
  "El proceso tiene NoNewPrivs activo y no puede elevar permisos con pkexec. Cierra y vuelve a abrir la app para instalar la actualización.";

export interface UpdaterLogger {
  info(message?: unknown): void;
  warn(message?: unknown): void;
  error(message?: unknown): void;
  debug?(message?: unknown): void;
}

export interface AutoUpdaterLike {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  isUpdaterActive(): boolean;
  checkForUpdates(): Promise<unknown>;
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void;
  on(event: "checking-for-update", listener: () => void): unknown;
  on(event: "update-not-available", listener: () => void): unknown;
  on(event: "update-available", listener: () => void): unknown;
  on(event: "download-progress", listener: (progress: { percent: number }) => void): unknown;
  on(event: "update-downloaded", listener: (info: { version: string }) => void): unknown;
  on(event: "error", listener: (error: Error) => void): unknown;
}

export interface NativeAutoUpdaterLike {
  on(event: "before-quit-for-update", listener: () => void): unknown;
}

export interface UpdaterControllerDeps {
  autoUpdater: AutoUpdaterLike;
  nativeAutoUpdater: NativeAutoUpdaterLike;
  currentVersion: string;
  usesLinuxPackageUpdater: boolean;
  hasNoNewPrivs: () => boolean;
  onSnapshot: (snapshot: UpdateSnapshot) => void;
  onBeforeQuitForUpdate: () => void;
  onQuit: (listener: () => void) => void;
  quit: () => void;
  relaunch: () => void;
  logger?: UpdaterLogger;
}

/** Parsea el campo `NoNewPrivs` de `/proc/self/status` en Linux. */
export function parseNoNewPrivs(procStatus: string): boolean {
  return /^NoNewPrivs:\s*1\b/m.test(procStatus);
}

/** Comprueba si el proceso actual tiene `PR_SET_NO_NEW_PRIVS` activo en Linux. */
export function hasProcessNoNewPrivs(
  platform: NodeJS.Platform = process.platform,
  readStatus: () => string = () => readFileSync("/proc/self/status", "utf8"),
): boolean {
  if (platform !== "linux") return false;
  try {
    return parseNoNewPrivs(readStatus());
  } catch {
    return false;
  }
}

/**
 * En Linux, los updaters de paquetes (`deb`, `rpm`, `pacman`) relanzan con `app.relaunch()`,
 * que en Electron fija `PR_SET_NO_NEW_PRIVS` (`NoNewPrivs: 1`) e impide que `pkexec`
 * eleve privilegios en la siguiente actualización.
 */
export function isLinuxPackageInstall({
  platform = process.platform,
  isPackaged,
  resourcesPath = process.resourcesPath,
  readFile = (filePath) => readFileSync(filePath, "utf8"),
}: {
  platform?: NodeJS.Platform;
  isPackaged: boolean;
  resourcesPath?: string;
  readFile?: (filePath: string) => string;
}): boolean {
  if (platform !== "linux" || !isPackaged) return false;
  try {
    const packageType = readFile(join(resourcesPath, "package-type")).trim();
    return LINUX_PACKAGE_TYPES.has(packageType);
  } catch {
    return false;
  }
}

function formatLogMessage(message: unknown): string {
  if (message instanceof Error) return message.stack ?? message.message;
  if (typeof message === "string") return message;
  try {
    return JSON.stringify(message);
  } catch {
    return String(message);
  }
}

/**
 * Logger persistente para `electron-updater` en `<logsDir>/updater.log` con rotación simple.
 * Nunca lanza excepciones para no interferir con el flujo de actualización.
 */
export function createUpdaterFileLogger(
  logsDir: string,
  { maxBytes = DEFAULT_MAX_LOG_BYTES }: { maxBytes?: number } = {},
): UpdaterLogger {
  const logPath = join(logsDir, "updater.log");
  const backupPath = join(logsDir, "updater.log.1");
  let dirReady = false;

  const write = (level: string, message?: unknown) => {
    try {
      if (!dirReady) {
        mkdirSync(logsDir, { recursive: true });
        dirReady = true;
      }
      try {
        if (statSync(logPath).size >= maxBytes) {
          renameSync(logPath, backupPath);
        }
      } catch {
        // El archivo aún no existe o no se pudo inspeccionar; seguimos escribiendo.
      }
      const line = `${new Date().toISOString()} [${level}] ${formatLogMessage(message)}\n`;
      appendFileSync(logPath, line, "utf8");
    } catch {
      // No bloquear la app si el sistema de archivos no permite escribir logs.
    }
  };

  return {
    info: (message) => write("INFO", message),
    warn: (message) => write("WARN", message),
    error: (message) => write("ERROR", message),
    debug: (message) => write("DEBUG", message),
  };
}

/** Controlador de actualizaciones desacoplado de Electron para poder probarlo en Vitest. */
export function createUpdaterController({
  autoUpdater,
  nativeAutoUpdater,
  currentVersion,
  usesLinuxPackageUpdater,
  hasNoNewPrivs,
  onSnapshot,
  onBeforeQuitForUpdate,
  onQuit,
  quit,
  relaunch,
  logger,
}: UpdaterControllerDeps) {
  const cannotElevateOnLinux = () => usesLinuxPackageUpdater && hasNoNewPrivs();

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = !cannotElevateOnLinux();

  const isActive = autoUpdater.isUpdaterActive();
  let snapshot: UpdateSnapshot = {
    currentVersion,
    status: isActive ? { state: "idle" } : { state: "unsupported" },
  };
  let isInstalling = false;
  let relaunchOnQuit = false;

  const setStatus = (status: UpdateStatus) => {
    snapshot = { ...snapshot, status };
    onSnapshot(snapshot);
  };

  autoUpdater.on("checking-for-update", () => setStatus({ state: "checking" }));
  autoUpdater.on("update-not-available", () => setStatus({ state: "up-to-date" }));
  autoUpdater.on("update-available", () => setStatus({ state: "downloading", percent: 0 }));
  autoUpdater.on("download-progress", ({ percent }) =>
    setStatus({ state: "downloading", percent: Math.round(percent) }),
  );
  autoUpdater.on("update-downloaded", ({ version }) => {
    if (cannotElevateOnLinux()) {
      autoUpdater.autoInstallOnAppQuit = false;
      logger?.warn(NO_NEW_PRIVS_INSTALL_ERROR);
      setStatus({ state: "ready", version, applyMode: "manual-restart" });
      return;
    }
    setStatus({ state: "ready", version, applyMode: "restart" });
  });
  autoUpdater.on("error", (error) => {
    logger?.error(error);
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
    onBeforeQuitForUpdate();
    if (relaunchOnQuit) {
      relaunchOnQuit = false;
      onQuit(relaunch);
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
    if (cannotElevateOnLinux()) {
      autoUpdater.autoInstallOnAppQuit = false;
      logger?.warn(NO_NEW_PRIVS_INSTALL_ERROR);
      setStatus({
        state: "ready",
        version: snapshot.status.version,
        applyMode: "manual-restart",
      });
      onBeforeQuitForUpdate();
      quit();
      return;
    }
    relaunchOnQuit = usesLinuxPackageUpdater;
    autoUpdater.quitAndInstall(true, !usesLinuxPackageUpdater);
  }

  return {
    getSnapshot: () => snapshot,
    check,
    apply,
  };
}
