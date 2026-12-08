import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { debounce, flushDebouncedCalls } from "./debounce";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  flushDebouncedCalls();
  vi.useRealTimers();
});

describe("debounce", () => {
  it("ejecuta solo la última llamada tras la espera", () => {
    const save = vi.fn();
    const debounced = debounce(save, 500);

    debounced.call("a");
    debounced.call("ab");
    vi.advanceTimersByTime(499);
    expect(save).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(save).toHaveBeenCalledExactlyOnceWith("ab");
  });

  it("flushDebouncedCalls ejecuta ya las llamadas pendientes y devuelve sus resultados", async () => {
    const saveText = vi.fn(async (text: string) => `guardado ${text}`);
    const saveDrawing = vi.fn(async () => "dibujo guardado");
    debounce(saveText, 500).call("hola");
    debounce(saveDrawing, 800).call();

    const results = await Promise.all(flushDebouncedCalls());

    expect(results).toEqual(["guardado hola", "dibujo guardado"]);
  });

  it("una llamada ya ejecutada no se repite al vaciar ni al vencer el temporizador", () => {
    const save = vi.fn();
    debounce(save, 500).call("hola");

    flushDebouncedCalls();
    flushDebouncedCalls();
    vi.advanceTimersByTime(500);

    expect(save).toHaveBeenCalledOnce();
  });

  it("una llamada que ya venció no queda pendiente", () => {
    const save = vi.fn();
    debounce(save, 500).call("hola");
    vi.advanceTimersByTime(500);

    flushDebouncedCalls();

    expect(save).toHaveBeenCalledOnce();
  });

  it("cancel descarta la llamada pendiente", () => {
    const save = vi.fn();
    const debounced = debounce(save, 500);
    debounced.call("hola");

    debounced.cancel();
    flushDebouncedCalls();
    vi.advanceTimersByTime(500);

    expect(save).not.toHaveBeenCalled();
  });
});
