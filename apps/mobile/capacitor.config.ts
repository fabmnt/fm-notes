import type { CapacitorConfig } from "@capacitor/cli";
import { KeyboardResize } from "@capacitor/keyboard";

const config: CapacitorConfig = {
  appId: process.env.CAPACITOR_APP_ID ?? "com.fabmnt.fmnotes",
  appName: "FM Notes",
  webDir: "dist",
  server: {
    // HTTPS en localhost habilita contexto seguro para MediaRecorder, Convex y rutas normales.
    androidScheme: "https",
  },
  plugins: {
    CapacitorUpdater: {
      // Las comprobaciones y descargas OTA las gestiona @fm-notes/platform contra GitHub Releases.
      autoUpdate: "off",
      statsUrl: "",
      resetWhenUpdate: true,
      keepUrlPathAfterReload: true,
    },
    Keyboard: {
      resize: KeyboardResize.Native,
      resizeOnFullScreen: true,
    },
    StatusBar: {
      overlaysWebView: false,
    },
  },
};

export default config;
