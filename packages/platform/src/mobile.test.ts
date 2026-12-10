import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMobilePlatform, type MobileBridge, type MobileUpdaterBridge } from "./mobile";
import { compareSemver, isNativeVersionCompatible } from "./mobile-manifest";

const VALID_CHECKSUM = "a".repeat(64);
const MANIFEST_URL =
  "https://github.com/fabmnt/fm-notes/releases/latest/download/android-latest.json";
const BUNDLE_URL = "https://github.com/fabmnt/fm-notes/releases/download/v0.3.0/android-bundle.zip";

const fetchMock = vi.fn<typeof fetch>();

function respondWith(body: unknown, init: ResponseInit = { status: 200 }) {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), init));
}

function hangUntilAborted<T>(_url: unknown, init?: RequestInit): Promise<T> {
  return new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
  });
}

function makeBridge(overrides: Partial<MobileUpdaterBridge> = {}): {
  bridge: MobileBridge;
  openExternal: ReturnType<typeof vi.fn<(url: string) => Promise<void>>>;
  download: ReturnType<typeof vi.fn<MobileUpdaterBridge["download"]>>;
  apply: ReturnType<typeof vi.fn<MobileUpdaterBridge["apply"]>>;
  notifyAppReady: ReturnType<typeof vi.fn<MobileUpdaterBridge["notifyAppReady"]>>;
  triggerResume: () => void;
} {
  const openExternal = vi.fn<(url: string) => Promise<void>>(async () => {});
  const download = vi.fn<MobileUpdaterBridge["download"]>(async (_bundle, onProgress) => {
    onProgress(40);
    onProgress(100);
    return { id: "bundle-0.3.0" };
  });
  const apply = vi.fn<MobileUpdaterBridge["apply"]>(async () => {});
  const notifyAppReady = vi.fn<MobileUpdaterBridge["notifyAppReady"]>(async () => {});
  let resumeListener: (() => void) | null = null;

  const bridge: MobileBridge = {
    openExternal,
    updates: {
      enabled: true,
      initialVersion: "0.2.5",
      manifestUrl: MANIFEST_URL,
      getVersions: async () => ({ currentVersion: "0.2.5", nativeVersion: "0.2.0" }),
      download,
      apply,
      notifyAppReady,
      onResume: (listener) => {
        resumeListener = listener;
        return () => {
          resumeListener = null;
        };
      },
      ...overrides,
    },
  };

  return {
    bridge,
    openExternal,
    download,
    apply,
    notifyAppReady,
    triggerResume: () => resumeListener?.(),
  };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("mobile-manifest semver", () => {
  it("compara versiones semver con o sin prefijo v y respeta precedencia de prerelease", () => {
    expect(compareSemver("v0.2.5", "0.2.5")).toBe(0);
    expect(compareSemver("0.3.0", "0.2.9")).toBe(1);
    expect(compareSemver("0.2.0", "0.10.0")).toBe(-1);
    expect(compareSemver("0.2.0", "0.2.0-rc.1")).toBe(1);
    expect(compareSemver("0.2.0-rc.1", "0.2.0")).toBe(-1);
    expect(compareSemver("0.2.0-beta.1", "0.2.0-alpha.1")).toBe(1);
    expect(compareSemver("0.2.0-rc.10", "0.2.0-rc.2")).toBe(1);
    expect(compareSemver("invalida", "0.2.0")).toBeNull();
  });

  it("valida compatibilidad con minNativeVersion incluyendo prereleases", () => {
    expect(isNativeVersionCompatible("0.2.0", "0.2.0")).toBe(true);
    expect(isNativeVersionCompatible("0.3.1", "0.2.0")).toBe(true);
    expect(isNativeVersionCompatible("0.1.9", "0.2.0")).toBe(false);
    expect(isNativeVersionCompatible("0.2.0-beta.1", "0.2.0")).toBe(false);
    expect(isNativeVersionCompatible("0.2.0", "0.2.0-beta.1")).toBe(true);
  });
});

describe("createMobilePlatform", () => {
  it("solo abre enlaces http y https en el navegador nativo", async () => {
    const { bridge, openExternal } = makeBridge({ enabled: false });
    const platform = createMobilePlatform(bridge);

    await platform.openExternal("https://example.com");
    await platform.openExternal("http://example.com");
    await platform.openExternal("javascript:alert(1)");
    await platform.openExternal("file:///etc/passwd");
    await platform.openExternal("not a url");

    expect(openExternal).toHaveBeenCalledTimes(2);
    expect(openExternal).toHaveBeenNthCalledWith(1, "https://example.com");
    expect(openExternal).toHaveBeenNthCalledWith(2, "http://example.com");
  });

  it("desactiva actualizaciones y no notifica appReady cuando enabled es false", async () => {
    const { bridge, notifyAppReady } = makeBridge({ enabled: false });
    const platform = createMobilePlatform(bridge);

    await platform.updates.check();

    expect(platform.updates.getSnapshot().status).toEqual({ state: "unsupported" });
    expect(notifyAppReady).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("notifica appReady al arrancar cuando enabled es true", () => {
    const { bridge, notifyAppReady } = makeBridge();
    createMobilePlatform(bridge);

    expect(notifyAppReady).toHaveBeenCalledOnce();
  });

  it("descarga una versión nueva compatible, reporta progreso y aplica tras leaveGuard", async () => {
    respondWith({
      version: "0.3.0",
      url: BUNDLE_URL,
      checksum: VALID_CHECKSUM,
      minNativeVersion: "0.2.0",
    });

    const { bridge, download, apply } = makeBridge();
    const platform = createMobilePlatform(bridge);
    const states: string[] = [];
    platform.updates.subscribe(() => {
      const s = platform.updates.getSnapshot().status;
      states.push(s.state === "downloading" ? `downloading:${s.percent}` : s.state);
    });

    await vi.waitFor(() => {
      expect(platform.updates.getSnapshot().status).toEqual({
        state: "ready",
        version: "0.3.0",
        applyMode: "restart",
      });
    });

    expect(download).toHaveBeenCalledWith(
      { version: "0.3.0", url: BUNDLE_URL, checksum: VALID_CHECKSUM },
      expect.any(Function),
    );
    expect(states).toContain("downloading:40");
    expect(states).toContain("downloading:100");

    expect(await platform.updates.apply()).toBe("applied");
    expect(apply).toHaveBeenCalledWith("bundle-0.3.0");
  });

  it("omite bundles OTA si el binario de Play Store no cumple minNativeVersion", async () => {
    respondWith({
      version: "0.4.0",
      url: BUNDLE_URL,
      checksum: VALID_CHECKSUM,
      minNativeVersion: "0.3.0",
    });

    const { bridge, download } = makeBridge({
      getVersions: async () => ({ currentVersion: "0.2.5", nativeVersion: "0.2.0" }),
    });
    const platform = createMobilePlatform(bridge);

    await platform.updates.check();

    expect(platform.updates.getSnapshot().status).toEqual({ state: "up-to-date" });
    expect(download).not.toHaveBeenCalled();
  });

  it("no degrada si la versión instalada es igual o superior a la del manifiesto", async () => {
    respondWith({
      version: "0.2.5",
      url: BUNDLE_URL,
      checksum: VALID_CHECKSUM,
      minNativeVersion: "0.2.0",
    });

    const { bridge, download } = makeBridge({
      getVersions: async () => ({ currentVersion: "0.3.0", nativeVersion: "0.3.0" }),
    });
    const platform = createMobilePlatform(bridge);

    await platform.updates.check();

    expect(platform.updates.getSnapshot().status).toEqual({ state: "up-to-date" });
    expect(download).not.toHaveBeenCalled();
  });

  it("espera a leaveGuard y permite forzar la actualización si el usuario acepta descartar cambios", async () => {
    respondWith({
      version: "0.3.0",
      url: BUNDLE_URL,
      checksum: VALID_CHECKSUM,
      minNativeVersion: "0.2.0",
    });

    const { bridge, apply } = makeBridge();
    const platform = createMobilePlatform(bridge);
    platform.leaveGuard.register(() => Promise.reject(new Error("sin conexión")));

    await platform.updates.check();
    expect(platform.updates.getSnapshot().status.state).toBe("ready");

    expect(await platform.updates.apply()).toBe("unsaved-changes");
    expect(apply).not.toHaveBeenCalled();

    expect(await platform.updates.apply({ discardUnsavedChanges: true })).toBe("applied");
    expect(apply).toHaveBeenCalledWith("bundle-0.3.0");
  });

  it("expone installError si falla al activar el bundle y permite reintentar", async () => {
    respondWith({
      version: "0.3.0",
      url: BUNDLE_URL,
      checksum: VALID_CHECKSUM,
      minNativeVersion: "0.2.0",
    });

    const { bridge, apply } = makeBridge();
    apply.mockRejectedValueOnce(new Error("checksum inválido"));
    const platform = createMobilePlatform(bridge);

    await platform.updates.check();
    await platform.updates.apply();

    expect(platform.updates.getSnapshot().status).toEqual({
      state: "ready",
      version: "0.3.0",
      applyMode: "restart",
      installError: "checksum inválido",
    });

    apply.mockResolvedValueOnce(undefined);
    expect(await platform.updates.apply()).toBe("applied");
    expect(apply).toHaveBeenCalledTimes(2);
  });

  it("evita invocaciones concurrentes de apply() y bloquea check() mientras leaveGuard espera", async () => {
    respondWith({
      version: "0.3.0",
      url: BUNDLE_URL,
      checksum: VALID_CHECKSUM,
      minNativeVersion: "0.2.0",
    });

    let resolveSave!: () => void;
    const { bridge, apply } = makeBridge();
    const platform = createMobilePlatform(bridge);
    platform.leaveGuard.register(
      () =>
        new Promise<void>((resolve) => {
          resolveSave = resolve;
        }),
    );

    await platform.updates.check();
    expect(platform.updates.getSnapshot().status.state).toBe("ready");

    const firstApply = platform.updates.apply();
    const secondApply = platform.updates.apply();
    const concurrentCheck = platform.updates.check();

    resolveSave();
    const [r1, r2] = await Promise.all([firstApply, secondApply, concurrentCheck]);

    expect(r1).toBe("applied");
    expect(r2).toBe("not-ready");
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledWith("bundle-0.3.0");
  });

  it("no borra readyBundleId si check() se dispara durante un reintento de apply() tras installError", async () => {
    respondWith({
      version: "0.3.0",
      url: BUNDLE_URL,
      checksum: VALID_CHECKSUM,
      minNativeVersion: "0.2.0",
    });

    const { bridge, apply } = makeBridge();
    apply.mockRejectedValueOnce(new Error("fallo temporal"));
    const platform = createMobilePlatform(bridge);

    await platform.updates.check();
    await platform.updates.apply();
    expect(platform.updates.getSnapshot().status).toMatchObject({
      state: "ready",
      installError: "fallo temporal",
    });

    let resolveSave!: () => void;
    platform.leaveGuard.register(
      () =>
        new Promise<void>((resolve) => {
          resolveSave = resolve;
        }),
    );

    apply.mockResolvedValueOnce(undefined);
    const retryApply = platform.updates.apply();
    await platform.updates.check();
    resolveSave();

    expect(await retryApply).toBe("applied");
    expect(apply).toHaveBeenCalledTimes(2);
    expect(apply).toHaveBeenNthCalledWith(2, "bundle-0.3.0");
  });

  it("rechaza manifiestos con URL no HTTPS o checksum inválido", async () => {
    respondWith({
      version: "0.3.0",
      url: "http://insecure.example/bundle.zip",
      checksum: "no-es-sha256",
      minNativeVersion: "0.2.0",
    });

    const { bridge, download } = makeBridge();
    const platform = createMobilePlatform(bridge);

    await platform.updates.check();

    expect(platform.updates.getSnapshot().status.state).toBe("error");
    expect(download).not.toHaveBeenCalled();
  });

  it("aborta por timeout y vuelve a comprobar al reanudar la app", async () => {
    fetchMock.mockImplementationOnce(hangUntilAborted);
    const { bridge, triggerResume } = makeBridge();
    const platform = createMobilePlatform(bridge, { requestTimeoutMs: 20 });

    const unsubscribe = platform.updates.subscribe(() => {});
    await vi.waitFor(() => {
      expect(platform.updates.getSnapshot().status.state).toBe("error");
    });

    respondWith({
      version: "0.2.5",
      url: BUNDLE_URL,
      checksum: VALID_CHECKSUM,
      minNativeVersion: "0.2.0",
    });
    triggerResume();

    await vi.waitFor(() => {
      expect(platform.updates.getSnapshot().status).toEqual({ state: "up-to-date" });
    });

    unsubscribe();
  });
});
