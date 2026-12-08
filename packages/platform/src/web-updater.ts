import { type AppUpdater, createUpdateStore } from "./updates";
import { VERSION_MANIFEST_FILE, versionManifestSchema } from "./version-manifest";

const DEFAULT_POLL_INTERVAL_MS = 5 * 60 * 1000;

export interface WebUpdaterOptions {
  /** Id de la build en ejecución (fecha ISO de compilación). Sin él, la app no se actualiza (desarrollo). */
  buildId: string | undefined;
  manifestUrl?: string;
  pollIntervalMs?: number;
}

/**
 * Compara el id de build en ejecución con el de `version.json` del despliegue actual.
 * Cualquier id distinto cuenta como versión nueva (también un rollback) y se aplica recargando.
 */
export function createWebUpdater({
  buildId,
  manifestUrl = `/${VERSION_MANIFEST_FILE}`,
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
}: WebUpdaterOptions): AppUpdater {
  const store = createUpdateStore({
    currentVersion: buildId ? formatBuildLabel(buildId) : "",
    status: buildId ? { state: "idle" } : { state: "unsupported" },
  });
  let stopPolling: (() => void) | null = null;

  async function check() {
    const { state } = store.get().status;
    const isBusyOrDone = state === "checking" || state === "ready";
    if (!buildId || isBusyOrDone) return;

    store.set({ status: { state: "checking" } });
    try {
      const latest = await fetchLatestBuildId(manifestUrl);
      store.set({
        status:
          latest === buildId
            ? { state: "up-to-date" }
            : { state: "ready", version: formatBuildLabel(latest), applyMode: "reload" },
      });
    } catch (error) {
      store.set({ status: { state: "error", message: errorMessage(error) } });
    }
  }

  function startPolling() {
    void check();
    const interval = setInterval(check, pollIntervalMs);
    const checkWhenVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    const hasDocument = typeof document !== "undefined";
    if (hasDocument) document.addEventListener("visibilitychange", checkWhenVisible);
    return () => {
      clearInterval(interval);
      if (hasDocument) document.removeEventListener("visibilitychange", checkWhenVisible);
    };
  }

  return {
    getSnapshot: store.get,
    subscribe(listener) {
      const unsubscribe = store.subscribe(listener);
      if (buildId && !stopPolling) stopPolling = startPolling();
      return () => {
        unsubscribe();
        if (store.listenerCount > 0) return;
        stopPolling?.();
        stopPolling = null;
      };
    },
    check,
    async apply() {
      if (store.get().status.state === "ready") window.location.reload();
    },
  };
}

async function fetchLatestBuildId(manifestUrl: string): Promise<string> {
  const response = await fetch(manifestUrl, { cache: "no-store" });
  if (!response.ok) throw new Error(`El servidor respondió ${response.status}`);
  return versionManifestSchema.parse(await response.json()).buildId;
}

function formatBuildLabel(buildId: string): string {
  const builtAt = new Date(buildId);
  if (Number.isNaN(builtAt.getTime())) return buildId;
  return builtAt.toLocaleString("es", { dateStyle: "medium", timeStyle: "short" });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
