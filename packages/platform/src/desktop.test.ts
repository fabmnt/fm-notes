import { describe, expect, it, vi } from "vitest";
import { createDesktopPlatform } from "./desktop";
import type { DesktopBridge, UpdateApplyMode, UpdateSnapshot } from "./index";

function readySnapshot(applyMode: UpdateApplyMode): UpdateSnapshot {
  return { currentVersion: "0.2.0", status: { state: "ready", version: "0.3.0", applyMode } };
}

/** Plataforma de escritorio con un puente falso que ya informa de una versión lista. */
async function desktopWithReadyUpdate({
  applyMode = "restart",
  saveTask = async () => {},
}: {
  applyMode?: UpdateApplyMode;
  saveTask?: () => Promise<void>;
} = {}) {
  const bridgeApply = vi.fn(async () => {});
  const bridge: DesktopBridge = {
    platform: "linux",
    openExternal: async () => {},
    updates: {
      getSnapshot: async () => readySnapshot(applyMode),
      onSnapshot: () => () => {},
      check: async () => {},
      apply: bridgeApply,
    },
  };
  const platform = createDesktopPlatform(bridge);
  platform.leaveGuard.register(saveTask);
  await vi.waitFor(() => expect(platform.updates.getSnapshot().status.state).toBe("ready"));
  return { updates: platform.updates, bridgeApply };
}

describe("createDesktopPlatform: aplicar actualización", () => {
  it("instala cuando los guardados terminan", async () => {
    const { updates, bridgeApply } = await desktopWithReadyUpdate();

    expect(await updates.apply()).toBe("applied");
    expect(bridgeApply).toHaveBeenCalledOnce();
  });

  it("no instala si un guardado falla y avisa de cambios sin guardar", async () => {
    const { updates, bridgeApply } = await desktopWithReadyUpdate({
      saveTask: () => Promise.reject(new Error("sin conexión")),
    });

    expect(await updates.apply()).toBe("unsaved-changes");
    expect(bridgeApply).not.toHaveBeenCalled();
  });

  it("instala igualmente si el usuario acepta perder los cambios", async () => {
    const { updates, bridgeApply } = await desktopWithReadyUpdate({
      saveTask: () => Promise.reject(new Error("sin conexión")),
    });

    expect(await updates.apply({ discardUnsavedChanges: true })).toBe("applied");
    expect(bridgeApply).toHaveBeenCalledOnce();
  });

  it("solo abre la descarga en macOS, sin esperar guardados", async () => {
    const { updates, bridgeApply } = await desktopWithReadyUpdate({
      applyMode: "download",
      saveTask: () => new Promise(() => {}),
    });

    expect(await updates.apply()).toBe("applied");
    expect(bridgeApply).toHaveBeenCalledOnce();
  });

  it("no hace nada si no hay versión lista", async () => {
    const bridgeApply = vi.fn(async () => {});
    const platform = createDesktopPlatform({
      platform: "linux",
      openExternal: async () => {},
      updates: {
        getSnapshot: async () => ({ currentVersion: "0.3.0", status: { state: "up-to-date" } }),
        onSnapshot: () => () => {},
        check: async () => {},
        apply: bridgeApply,
      },
    });

    expect(await platform.updates.apply()).toBe("not-ready");
    expect(bridgeApply).not.toHaveBeenCalled();
  });
});
