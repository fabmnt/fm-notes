import type { AudioCapture } from "./audio-capture";
import type { LeaveGuard } from "./leave-guard";
import type { AppUpdater, UpdateSnapshot } from "./updates";

export {
  type AcquiredAudioSession,
  type AudioCapture,
  AudioCaptureError,
  type AudioCaptureErrorCode,
  type AudioInputDevice,
  type AudioInputListResult,
  type AudioRecordingMode,
  createBrowserAudioCapture,
  pickAudioMimeType,
  toAudioCaptureError,
} from "./audio-capture";
export type { LeaveGuard } from "./leave-guard";
export type {
  AppUpdater,
  UpdateApplyMode,
  UpdateApplyResult,
  UpdateSnapshot,
  UpdateStatus,
} from "./updates";

/**
 * Lo que cambia entre navegador y Electron. Los datos NO pasan por aquí:
 * ambos entornos hablan directamente con Convex.
 */
export interface Platform {
  kind: "web" | "desktop";
  /** Cómo se incrusta una web dentro de la app: iframe (limitado por X-Frame-Options) o webview nativo. */
  webEmbed: "iframe" | "webview";
  openExternal(url: string): Promise<void>;
  updates: AppUpdater;
  /** Lo que debe terminar antes de recargar o cerrar la app. La app registra sus guardados aquí. */
  leaveGuard: LeaveGuard;
  /** Captura de micrófono, audio de la PC o ambos mezclados. */
  audioCapture: AudioCapture;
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
