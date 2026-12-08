import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWebUpdater } from "./web-updater";

const RUNNING_BUILD = "2026-12-08T10:00:00.000Z";
const NEW_BUILD = "2026-12-08T12:30:00.000Z";

const fetchMock = vi.fn<typeof fetch>();

function respondWith(body: unknown, init: ResponseInit = { status: 200 }) {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), init));
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("createWebUpdater", () => {
  it("no busca actualizaciones sin id de build (desarrollo)", async () => {
    const updater = createWebUpdater({ buildId: undefined });

    await updater.check();

    expect(updater.getSnapshot()).toEqual({ currentVersion: "", status: { state: "unsupported" } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("pide el manifiesto sin caché del navegador", async () => {
    respondWith({ buildId: RUNNING_BUILD });
    const updater = createWebUpdater({ buildId: RUNNING_BUILD, manifestUrl: "/v.json" });

    await updater.check();

    expect(fetchMock).toHaveBeenCalledWith("/v.json", { cache: "no-store" });
  });

  it("queda al día si el despliegue tiene el mismo id", async () => {
    respondWith({ buildId: RUNNING_BUILD });
    const updater = createWebUpdater({ buildId: RUNNING_BUILD });

    await updater.check();

    expect(updater.getSnapshot().status).toEqual({ state: "up-to-date" });
  });

  it("ofrece recargar si el despliegue tiene otro id", async () => {
    respondWith({ buildId: NEW_BUILD });
    const updater = createWebUpdater({ buildId: RUNNING_BUILD });

    await updater.check();

    expect(updater.getSnapshot().status).toMatchObject({ state: "ready", applyMode: "reload" });
  });

  it.each([
    ["una respuesta HTTP de error", () => respondWith({ buildId: NEW_BUILD }, { status: 500 })],
    ["un manifiesto sin buildId", () => respondWith({ version: NEW_BUILD })],
    ["un buildId vacío", () => respondWith({ buildId: "" })],
    [
      "HTML en vez de JSON",
      () => fetchMock.mockResolvedValue(new Response("<!doctype html>", { status: 200 })),
    ],
    ["un fallo de red", () => fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))],
  ])("pasa a error con %s", async (_case, arrange) => {
    arrange();
    const updater = createWebUpdater({ buildId: RUNNING_BUILD });

    await updater.check();

    expect(updater.getSnapshot().status.state).toBe("error");
  });

  it("se recupera de un error en la siguiente comprobación", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const updater = createWebUpdater({ buildId: RUNNING_BUILD });
    await updater.check();

    respondWith({ buildId: RUNNING_BUILD });
    await updater.check();

    expect(updater.getSnapshot().status).toEqual({ state: "up-to-date" });
  });

  it("deja de comprobar cuando ya hay una versión lista", async () => {
    respondWith({ buildId: NEW_BUILD });
    const updater = createWebUpdater({ buildId: RUNNING_BUILD });
    await updater.check();

    await updater.check();

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("avisa a los suscriptores de cada cambio", async () => {
    respondWith({ buildId: NEW_BUILD });
    const updater = createWebUpdater({ buildId: RUNNING_BUILD, pollIntervalMs: 60_000 });
    const states: string[] = [];
    const unsubscribe = updater.subscribe(() => states.push(updater.getSnapshot().status.state));

    await vi.waitFor(() => expect(states).toEqual(["checking", "ready"]));
    unsubscribe();
  });

  it("comprueba al suscribirse y periódicamente, y para sin suscriptores", async () => {
    vi.useFakeTimers();
    respondWith({ buildId: RUNNING_BUILD });
    const updater = createWebUpdater({ buildId: RUNNING_BUILD, pollIntervalMs: 1000 });

    const unsubscribe = updater.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1000);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    unsubscribe();
    await vi.advanceTimersByTimeAsync(5000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("solo recarga la página cuando hay una versión lista", async () => {
    const reload = vi.fn();
    vi.stubGlobal("window", { location: { reload } });
    respondWith({ buildId: NEW_BUILD });
    const updater = createWebUpdater({ buildId: RUNNING_BUILD });

    await updater.apply();
    expect(reload).not.toHaveBeenCalled();

    await updater.check();
    await updater.apply();
    expect(reload).toHaveBeenCalledOnce();
  });
});
