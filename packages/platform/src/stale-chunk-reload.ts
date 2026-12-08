import type { LeaveGuard } from "./leave-guard";

/** Evento que Vite lanza en `window` cuando falla la carga de un chunk importado bajo demanda. */
const PRELOAD_ERROR_EVENT = "vite:preloadError";
const RELOADED_BUILD_KEY = "fm-notes:stale-chunk-reload";

interface StaleChunkReloadOptions {
  /** Id de la build en ejecución. Sin él (desarrollo) no hace nada. */
  buildId: string | undefined;
  /** Se espera antes de recargar para no perder guardados pendientes. */
  leaveGuard: LeaveGuard;
}

/**
 * Tras un despliegue, los chunks de la build anterior dejan de existir y una pestaña
 * vieja falla al cargarlos. Recargar trae la build nueva.
 *
 * Recarga como mucho una vez por build (recordado en `sessionStorage`): si el chunk
 * tampoco existe en la build nueva, el error se propaga en vez de entrar en bucle.
 * Devuelve la función que quita el listener.
 */
export function reloadOnStaleChunks({ buildId, leaveGuard }: StaleChunkReloadOptions): () => void {
  if (!buildId) return () => {};

  const handlePreloadError = (event: Event) => {
    if (!claimReload(buildId)) return;
    event.preventDefault();
    void leaveGuard.settle().then(() => window.location.reload());
  };
  window.addEventListener(PRELOAD_ERROR_EVENT, handlePreloadError);
  return () => window.removeEventListener(PRELOAD_ERROR_EVENT, handlePreloadError);
}

function claimReload(buildId: string): boolean {
  try {
    if (sessionStorage.getItem(RELOADED_BUILD_KEY) === buildId) return false;
    sessionStorage.setItem(RELOADED_BUILD_KEY, buildId);
    return true;
  } catch {
    // Sin almacenamiento no se puede evitar un bucle de recargas: mejor no recargar.
    return false;
  }
}
