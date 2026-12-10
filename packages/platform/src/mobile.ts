import type { AppUpdater, Platform } from "./index";
import { createLeaveGuard, type LeaveGuard } from "./leave-guard";
import {
  compareSemver,
  isNativeVersionCompatible,
  type MobileUpdateManifest,
  mobileUpdateManifestSchema,
  normalizeSemver,
} from "./mobile-manifest";
import { createUpdateStore } from "./updates";

const DEFAULT_POLL_INTERVAL_MS = 60 * 60 * 1000;
const DEFAULT_REQUEST_TIMEOUT_MS = 15 * 1000;

export interface MobileVersions {
  /** Versión actualmente ejecutada (bundle OTA activo o versión nativa de Play Store). */
  currentVersion: string;
  /** Versión del binario nativo instalado desde Google Play (`versionName`). */
  nativeVersion: string;
}

export interface MobileUpdateDownloadRequest {
  version: string;
  url: string;
  checksum: string;
}

export interface MobileUpdaterBridge {
  /** `false` en desarrollo o fuera de Capacitor nativo; desactiva las comprobaciones OTA. */
  enabled: boolean;
  /** Etiqueta inicial conocida antes de leer versiones del puente nativo. */
  initialVersion?: string;
  /** URL del manifiesto `android-latest.json` publicado en GitHub Releases. */
  manifestUrl: string;
  getVersions(): Promise<MobileVersions>;
  download(
    bundle: MobileUpdateDownloadRequest,
    onProgress: (percent: number) => void,
  ): Promise<{ id: string }>;
  /** Activa el bundle descargado y recarga el WebView. */
  apply(bundleId: string): Promise<void>;
  /** Confirma al plugin OTA que el bundle en ejecución arrancó sano para evitar rollback. */
  notifyAppReady(): Promise<void>;
  /** Suscripción opcional al volver la app desde segundo plano. */
  onResume?: (listener: () => void) => () => void;
}

export interface MobileBridge {
  openExternal(url: string): Promise<void>;
  updates: MobileUpdaterBridge;
}

export interface MobilePlatformOptions {
  pollIntervalMs?: number;
  requestTimeoutMs?: number;
}

function isAllowedExternalUrl(raw: string): boolean {
  try {
    const protocol = new URL(raw).protocol;
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

export function createMobilePlatform(
  bridge: MobileBridge,
  options: MobilePlatformOptions = {},
): Platform {
  const leaveGuard = createLeaveGuard();
  return {
    kind: "mobile",
    webEmbed: "iframe",
    async openExternal(url) {
      if (!isAllowedExternalUrl(url)) return;
      await bridge.openExternal(url);
    },
    updates: createMobileUpdater({
      bridge: bridge.updates,
      leaveGuard,
      ...options,
    }),
    leaveGuard,
  };
}

export interface MobileUpdaterOptions extends MobilePlatformOptions {
  bridge: MobileUpdaterBridge;
  leaveGuard: LeaveGuard;
}

/**
 * Busca actualizaciones OTA del bundle web (JS/CSS/HTML) en el manifiesto de GitHub Releases,
 * comprueba compatibilidad con el binario de Play Store (`minNativeVersion`), descarga en segundo
 * plano con verificación SHA-256 y aplica al reiniciar esperando a `leaveGuard`.
 */
export function createMobileUpdater({
  bridge,
  leaveGuard,
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
  requestTimeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
}: MobileUpdaterOptions): AppUpdater {
  const initialVersion = bridge.initialVersion ? normalizeSemver(bridge.initialVersion) : "";
  const store = createUpdateStore({
    currentVersion: initialVersion,
    status: bridge.enabled ? { state: "idle" } : { state: "unsupported" },
  });

  let stopPolling: (() => void) | null = null;
  let readyBundleId: string | null = null;
  let isChecking = false;
  let isApplying = false;

  if (bridge.enabled) {
    void bridge.notifyAppReady().catch(() => {});
    void bridge
      .getVersions()
      .then(({ currentVersion }) => {
        const normalized = normalizeSemver(currentVersion);
        if (normalized) store.set({ currentVersion: normalized });
      })
      .catch(() => {});
  }

  async function check() {
    const { status } = store.get();
    const isBusyOrDone =
      isChecking ||
      isApplying ||
      status.state === "checking" ||
      status.state === "downloading" ||
      (status.state === "ready" && status.installError === undefined);
    if (!bridge.enabled || isBusyOrDone) return;

    isChecking = true;
    readyBundleId = null;
    store.set({ status: { state: "checking" } });

    try {
      const versions = await bridge.getVersions();
      const currentVersion = normalizeSemver(versions.currentVersion);
      const nativeVersion = normalizeSemver(versions.nativeVersion);
      store.set({ currentVersion });

      const manifest = await fetchMobileManifest(bridge.manifestUrl, requestTimeoutMs);
      if (!isNativeVersionCompatible(nativeVersion, manifest.minNativeVersion)) {
        // El bundle requiere una versión nativa más nueva: llegará vía Google Play.
        store.set({ status: { state: "up-to-date" } });
        return;
      }

      const comparison = compareSemver(manifest.version, currentVersion);
      if (comparison === null || comparison <= 0) {
        store.set({ status: { state: "up-to-date" } });
        return;
      }

      const targetVersion = normalizeSemver(manifest.version);
      store.set({ status: { state: "downloading", percent: 0 } });

      const downloaded = await bridge.download(
        {
          version: targetVersion,
          url: manifest.url,
          checksum: manifest.checksum,
        },
        (percent) => {
          if (store.get().status.state !== "downloading") return;
          const clamped = Math.max(0, Math.min(100, Math.round(percent)));
          store.set({ status: { state: "downloading", percent: clamped } });
        },
      );

      readyBundleId = downloaded.id;
      store.set({
        status: { state: "ready", version: targetVersion, applyMode: "restart" },
      });
    } catch (error) {
      readyBundleId = null;
      store.set({ status: { state: "error", message: errorMessage(error) } });
    } finally {
      isChecking = false;
    }
  }

  function startPolling() {
    void check();
    const interval = setInterval(() => {
      void check();
    }, pollIntervalMs);
    const offResume = bridge.onResume?.(() => {
      void check();
    });
    return () => {
      clearInterval(interval);
      offResume?.();
    };
  }

  return {
    getSnapshot: store.get,
    subscribe(listener) {
      const unsubscribe = store.subscribe(listener);
      if (bridge.enabled && stopPolling === null) stopPolling = startPolling();
      return () => {
        unsubscribe();
        if (store.listenerCount === 0) {
          stopPolling?.();
          stopPolling = null;
        }
      };
    },
    check,
    async apply({ discardUnsavedChanges = false } = {}) {
      const { status } = store.get();
      const bundleId = readyBundleId;
      if (isApplying || status.state !== "ready" || !bundleId) return "not-ready";

      isApplying = true;
      let isSettled: boolean;
      try {
        isSettled = await leaveGuard.settle();
      } catch (error) {
        isApplying = false;
        throw error;
      }

      if (!isSettled && !discardUnsavedChanges) {
        isApplying = false;
        return "unsaved-changes";
      }

      try {
        await bridge.apply(bundleId);
        return "applied";
      } catch (error) {
        isApplying = false;
        const current = store.get().status;
        if (current.state === "ready") {
          store.set({ status: { ...current, installError: errorMessage(error) } });
        }
        return "applied";
      }
    },
  };
}

async function fetchMobileManifest(
  manifestUrl: string,
  timeoutMs: number,
): Promise<MobileUpdateManifest> {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(new Error("Tiempo de espera agotado")),
    timeoutMs,
  );
  try {
    const response = await fetch(manifestUrl, {
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const parsed = mobileUpdateManifestSchema.safeParse(await response.json());
    if (!parsed.success) throw new Error("Manifiesto de actualización móvil inválido");
    return parsed.data;
  } finally {
    clearTimeout(timeout);
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
