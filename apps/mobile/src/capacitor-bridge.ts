import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";
import { CapacitorUpdater } from "@capgo/capacitor-updater";
import type { MobileBridge, MobileUpdateDownloadRequest } from "@fm-notes/platform/mobile";

export interface CapacitorBridgeOptions {
  /** Versión empaquetada en este bundle (semver). */
  bundleVersion: string;
  /** Versión nativa de respaldo si no se lee desde Capacitor. */
  fallbackNativeVersion: string;
  /** URL del manifiesto `android-latest.json`. Vacía en desarrollo desactiva OTA. */
  manifestUrl: string;
}

/**
 * Implementa `MobileBridge` sobre los plugins de Capacitor para Android.
 * En navegador (`pnpm dev:mobile`) cae a comportamiento web seguro y desactiva OTA.
 */
export function createCapacitorBridge({
  bundleVersion,
  fallbackNativeVersion,
  manifestUrl,
}: CapacitorBridgeOptions): MobileBridge {
  const isNative = Capacitor.isNativePlatform();
  const updatesEnabled = isNative && Boolean(manifestUrl);

  return {
    async openExternal(url) {
      if (!isNative) {
        window.open(url, "_blank", "noopener,noreferrer");
        return;
      }
      await Browser.open({ url, presentationStyle: "popover" });
    },
    updates: {
      enabled: updatesEnabled,
      initialVersion: bundleVersion,
      manifestUrl,
      async getVersions() {
        const [currentResult, appInfo] = await Promise.all([
          CapacitorUpdater.current(),
          App.getInfo().catch(() => null),
        ]);
        const nativeVersion = currentResult.native || appInfo?.version || fallbackNativeVersion;
        const currentVersion =
          currentResult.bundle.id === "builtin"
            ? bundleVersion || nativeVersion
            : currentResult.bundle.version || bundleVersion || nativeVersion;
        return { currentVersion, nativeVersion };
      },
      async download(bundle: MobileUpdateDownloadRequest, onProgress) {
        const listener = await CapacitorUpdater.addListener("updaterEvent", (event) => {
          if (event.type === "download") onProgress(event.data.percent);
        });
        try {
          const downloaded = await CapacitorUpdater.download({
            url: bundle.url,
            version: bundle.version,
            checksum: bundle.checksum,
          });
          return { id: downloaded.id };
        } finally {
          await listener.remove();
        }
      },
      async apply(bundleId) {
        await CapacitorUpdater.set({ id: bundleId });
      },
      async notifyAppReady() {
        await CapacitorUpdater.notifyAppReady();
      },
      onResume(listener) {
        let active = true;
        let removeHandle: (() => void) | null = null;
        void App.addListener("appStateChange", ({ isActive }) => {
          if (isActive) listener();
        }).then((handle) => {
          if (!active) {
            void handle.remove();
            return;
          }
          removeHandle = () => {
            void handle.remove();
          };
        });
        return () => {
          active = false;
          removeHandle?.();
        };
      },
    },
  };
}
