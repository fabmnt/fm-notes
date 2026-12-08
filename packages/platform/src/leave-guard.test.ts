import { afterEach, describe, expect, it, vi } from "vitest";
import { createLeaveGuard } from "./leave-guard";

afterEach(() => {
  vi.useRealTimers();
});

describe("createLeaveGuard", () => {
  it("resuelve true sin tareas", async () => {
    expect(await createLeaveGuard().settle()).toBe(true);
  });

  it("espera a todas las tareas y resuelve true", async () => {
    const guard = createLeaveGuard();
    const finished: string[] = [];
    guard.register(async () => void finished.push("a"));
    guard.register(async () => void finished.push("b"));

    expect(await guard.settle()).toBe(true);
    expect(finished.sort()).toEqual(["a", "b"]);
  });

  it("resuelve false sin lanzar si una tarea falla", async () => {
    const guard = createLeaveGuard();
    guard.register(async () => {
      throw new Error("guardado rechazado");
    });

    expect(await guard.settle()).toBe(false);
  });

  it("resuelve false si una tarea supera el tiempo límite", async () => {
    vi.useFakeTimers();
    const guard = createLeaveGuard({ timeoutMs: 1000 });
    guard.register(() => new Promise(() => {}));

    const settling = guard.settle();
    await vi.advanceTimersByTimeAsync(1000);

    expect(await settling).toBe(false);
  });

  it("ignora las tareas quitadas", async () => {
    const guard = createLeaveGuard();
    const unregister = guard.register(async () => {
      throw new Error("no debería ejecutarse");
    });
    unregister();

    expect(await guard.settle()).toBe(true);
  });
});
