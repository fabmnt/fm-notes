import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  vi.unstubAllGlobals();
});

describe("reloadOnStaleChunks", () => {
  it("recarga y evita el error cuando falta un chunk de la build anterior", () => {
    stopListening = reloadOnStaleChunks("build-a");

    const event = failChunkLoad();

    expect(reload).toHaveBeenCalledOnce();
    expect(event.defaultPrevented).toBe(true);
  });

  it("no recarga dos veces la misma build para no entrar en bucle", () => {
    stopListening = reloadOnStaleChunks("build-a");
    failChunkLoad();

    const second = failChunkLoad();

    expect(reload).toHaveBeenCalledOnce();
    expect(second.defaultPrevented).toBe(false);
  });

  it("vuelve a recargar una vez si la build nueva tampoco encuentra el chunk", () => {
    stopListening = reloadOnStaleChunks("build-a");
    failChunkLoad();
    stopListening();

    stopListening = reloadOnStaleChunks("build-b");
    failChunkLoad();
    failChunkLoad();

    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("no recarga si no hay sessionStorage", () => {
    vi.stubGlobal("sessionStorage", {
      getItem: () => {
        throw new DOMException("blocked", "SecurityError");
      },
    });
    stopListening = reloadOnStaleChunks("build-a");

    const event = failChunkLoad();

    expect(reload).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it("no hace nada en desarrollo (sin id de build)", () => {
    stopListening = reloadOnStaleChunks(undefined);

    failChunkLoad();

    expect(reload).not.toHaveBeenCalled();
  });
});
