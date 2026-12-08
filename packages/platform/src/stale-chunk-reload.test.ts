import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LeaveGuard } from "./leave-guard";
import { reloadOnStaleChunks } from "./stale-chunk-reload";

const reload = vi.fn();
let stopListening = () => {};

function memoryStorage(): Pick<Storage, "getItem" | "setItem"> {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
  };
}

/** Guardia cuyas esperas terminan cuando el test llama a `finish`. */
function controlledGuard() {
  const waiting: Array<(settled: boolean) => void> = [];
  const guard: LeaveGuard = {
    register: () => () => {},
    settle: () => new Promise((resolve) => waiting.push(resolve)),
  };
  return {
    guard,
    finish: async (settled = true) => {
      for (const resolve of waiting.splice(0)) resolve(settled);
      await Promise.resolve();
    },
  };
}

function listen(buildId: string | undefined, guard: LeaveGuard) {
  stopListening();
  stopListening = reloadOnStaleChunks({ buildId, leaveGuard: guard });
}

function failChunkLoad(): Event {
  const event = new Event("vite:preloadError", { cancelable: true });
  window.dispatchEvent(event);
  return event;
}

beforeEach(() => {
  reload.mockReset();
  vi.stubGlobal("window", Object.assign(new EventTarget(), { location: { reload } }));
  vi.stubGlobal("sessionStorage", memoryStorage());
});

afterEach(() => {
  stopListening();
  stopListening = () => {};
  vi.unstubAllGlobals();
});

describe("reloadOnStaleChunks", () => {
  it("evita el error y recarga cuando terminan los guardados pendientes", async () => {
    const { guard, finish } = controlledGuard();
    listen("build-a", guard);

    const event = failChunkLoad();
    expect(event.defaultPrevented).toBe(true);
    expect(reload).not.toHaveBeenCalled();

    await finish();
    expect(reload).toHaveBeenCalledOnce();
  });

  it("recarga aunque los guardados no terminen a tiempo (el navegador pregunta)", async () => {
    const { guard, finish } = controlledGuard();
    listen("build-a", guard);

    failChunkLoad();
    await finish(false);

    expect(reload).toHaveBeenCalledOnce();
  });

  it("no recarga dos veces la misma build para no entrar en bucle", async () => {
    const { guard, finish } = controlledGuard();
    listen("build-a", guard);
    failChunkLoad();

    const second = failChunkLoad();
    await finish();

    expect(reload).toHaveBeenCalledOnce();
    expect(second.defaultPrevented).toBe(false);
  });

  it("vuelve a recargar una vez si la build nueva tampoco encuentra el chunk", async () => {
    const { guard, finish } = controlledGuard();
    listen("build-a", guard);
    failChunkLoad();
    await finish();

    listen("build-b", guard);
    failChunkLoad();
    failChunkLoad();
    await finish();

    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("no recarga si no hay sessionStorage", async () => {
    vi.stubGlobal("sessionStorage", {
      getItem: () => {
        throw new DOMException("blocked", "SecurityError");
      },
    });
    const { guard, finish } = controlledGuard();
    listen("build-a", guard);

    const event = failChunkLoad();
    await finish();

    expect(reload).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it("no hace nada en desarrollo (sin id de build)", async () => {
    const { guard, finish } = controlledGuard();
    listen(undefined, guard);

    failChunkLoad();
    await finish();

    expect(reload).not.toHaveBeenCalled();
  });
});
