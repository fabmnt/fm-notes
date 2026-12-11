import { app, BrowserWindow, desktopCapturer, session } from "electron";
import { applyAudioCaptureSwitches, createDisplayMediaHandler } from "./audio-capture-controller";

/** Configura flags de Chromium para captura de audio del sistema antes de `app.whenReady()`. */
export function configureAudioCaptureSwitches(): void {
  applyAudioCaptureSwitches(app.commandLine, process.platform);
}

/** Registra la captura automática de audio del sistema para las ventanas principales de FM Notes. */
export function setupSystemAudioCapture(): void {
  session.defaultSession.setDisplayMediaRequestHandler(
    createDisplayMediaHandler({
      isAllowedFrame: (frame) =>
        frame !== null &&
        BrowserWindow.getAllWindows().some(
          (win) => !win.isDestroyed() && win.webContents.mainFrame === frame,
        ),
      getScreenSources: () => desktopCapturer.getSources({ types: ["screen"] }),
    }),
  );
}
