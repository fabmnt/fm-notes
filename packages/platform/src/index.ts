/**
 * Lo que cambia entre navegador y Electron. Los datos NO pasan por aquí:
 * ambos entornos hablan directamente con Convex.
 */
export interface Platform {
  kind: "web" | "desktop";
  /** Cómo se incrusta una web dentro de la app: iframe (limitado por X-Frame-Options) o webview nativo. */
  webEmbed: "iframe" | "webview";
  openExternal(url: string): Promise<void>;
}

/** Canales IPC compartidos entre main y preload de Electron. */
export const IPC = {
  openExternal: "fm:open-external",
} as const;

/** API que el preload de Electron expone en `window.fmNotes`. */
export interface DesktopBridge {
  openExternal(url: string): Promise<void>;
  platform: string;
}
