import { join } from "node:path";
import { IPC } from "@fm-notes/platform";
import { app, BrowserWindow, ipcMain, shell } from "electron";
import { configureAudioCaptureSwitches, setupSystemAudioCapture } from "./audio-capture";
import { setupAutoUpdates } from "./updater";

configureAudioCaptureSwitches();

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 800,
    minHeight: 560,
    title: "FM Notes",
    icon: join(app.getAppPath(), "build/icon.png"),
    show: false,
    webPreferences: {
      preload: join(import.meta.dirname, "../preload/index.mjs"),
      sandbox: false,
      contextIsolation: true,
      // Permite <webview> para ver páginas dentro de la app sin las limitaciones del iframe.
      webviewTag: true,
    },
  });

  win.setMenuBarVisibility(false);
  win.once("ready-to-show", () => win.show());

  // Los enlaces que intentan abrir ventana nueva van al navegador del sistema.
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    win.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    win.loadFile(join(import.meta.dirname, "../renderer/index.html"));
  }
}

// Endurece los <webview>: sin preload ni node, sin ventanas emergentes.
app.on("web-contents-created", (_e, contents) => {
  contents.on("will-attach-webview", (_ev, webPreferences) => {
    delete webPreferences.preload;
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
  });
});

ipcMain.handle(IPC.openExternal, (_e, url: string) => {
  const { protocol } = new URL(url);
  if (protocol === "http:" || protocol === "https:") return shell.openExternal(url);
});

app.whenReady().then(() => {
  setupSystemAudioCapture();
  setupAutoUpdates();
  createWindow();
});

app.on("window-all-closed", () => app.quit());
