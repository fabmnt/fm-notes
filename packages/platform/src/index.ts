import type { LeaveGuard } from "./leave-guard";
import type { AppUpdater, UpdateSnapshot } from "./updates";

export type { LeaveGuard } from "./leave-guard";
export type {
  AppUpdater,
  UpdateApplyMode,
  UpdateApplyResult,
  UpdateSnapshot,
  UpdateStatus,
} from "./updates";

/**
 * Lo que cambia entre navegador, Electron y móvil (Capacitor). Los datos NO pasan por aquí:
 * todos los entornos hablan directamente con Convex.
 */
export interface Platform {
  kind: "web" | "desktop" | "mobile";
  /** Cómo se incrusta una web dentro de la app: iframe (limitado por X-Frame-Options) o webview nativo. */
  webEmbed: "iframe" | "webview";
  openExternal(url: string): Promise<void>;
  updates: AppUpdater;
  /** Lo que debe terminar antes de recargar o cerrar la app. La app registra sus guardados aquí. */
  leaveGuard: LeaveGuard;
}

/** Canales IPC compartidos entre main y preload de Electron. */
export const IPC = {
  openExternal: "fm:open-external",
  updateGetSnapshot: "fm:update-get-snapshot",
  /** Evento main → renderer con cada cambio de `UpdateSnapshot`. */
  updateSnapshot: "fm:update-snapshot",
  updateCheck: "fm:update-check",
  updateApply: "fm:update-apply",
} as const;

/** API que el preload de Electron expone en `window.fmNotes`. */
export interface DesktopBridge {
  openExternal(url: string): Promise<void>;
  platform: string;
  updates: {
    getSnapshot(): Promise<UpdateSnapshot>;
    onSnapshot(listener: (snapshot: UpdateSnapshot) => void): () => void;
    check(): Promise<void>;
    /** Instala la versión lista. El renderer ya esperó a sus guardados: no lo bloquea `beforeunload`. */
    apply(): Promise<void>;
  };
}
