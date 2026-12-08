import { type DesktopBridge, IPC } from "@fm-notes/platform";
import { contextBridge, ipcRenderer } from "electron";

const bridge: DesktopBridge = {
  platform: process.platform,
  openExternal: (url) => ipcRenderer.invoke(IPC.openExternal, url),
};

contextBridge.exposeInMainWorld("fmNotes", bridge);
