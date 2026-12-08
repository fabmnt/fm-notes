import { type DesktopBridge, IPC, type UpdateSnapshot } from "@fm-notes/platform";
import { contextBridge, type IpcRendererEvent, ipcRenderer } from "electron";

const bridge: DesktopBridge = {
  platform: process.platform,
  openExternal: (url) => ipcRenderer.invoke(IPC.openExternal, url),
  updates: {
    getSnapshot: () => ipcRenderer.invoke(IPC.updateGetSnapshot),
    onSnapshot(listener) {
      const forward = (_event: IpcRendererEvent, snapshot: UpdateSnapshot) => listener(snapshot);
      ipcRenderer.on(IPC.updateSnapshot, forward);
      return () => {
        ipcRenderer.off(IPC.updateSnapshot, forward);
      };
    },
    check: () => ipcRenderer.invoke(IPC.updateCheck),
    apply: () => ipcRenderer.invoke(IPC.updateApply),
  },
};

contextBridge.exposeInMainWorld("fmNotes", bridge);
