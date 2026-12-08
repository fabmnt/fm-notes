/** Evento que Vite lanza en `window` cuando falla la carga de un chunk importado bajo demanda. */
const PRELOAD_ERROR_EVENT = "vite:preloadError";
const RELOADED_BUILD_KEY = "fm-notes:stale-chunk-reload";

/**
 * Tras un despliegue, los chunks de la build anterior dejan de existir y una pestaña
 * vieja falla al cargarlos. Recargar trae la build nueva.
 *
 * Recarga como mucho una vez por build (recordado en `sessionStorage`): si el chunk
 * tampoco existe en la build nueva, el error se propaga en vez de entrar en bucle.
 * Sin `buildId` (desarrollo) no hace nada. Devuelve la función que quita el listener.
 */
export function reloadOnStaleChunks(buildId: string | undefined): () => void {
  if (!buildId) return () => {};

  const handlePreloadError = (event: Event) => {
    if (!claimReload(buildId)) return;
    event.preventDefault();
    window.location.reload();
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
