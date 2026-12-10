/** Cómo se aplica una versión lista para instalar. */
export type UpdateApplyMode =
  /** Web: recargar la página carga el despliegue nuevo. */
  | "reload"
  /** Escritorio: la versión ya está descargada y se instala al reiniciar. */
  | "restart"
  /**
   * Escritorio en Linux con `NoNewPrivs` activo: la sesión actual no puede elevar
   * privilegios con `pkexec`, así que el usuario debe cerrar y volver a abrir la app.
   */
  | "manual-restart";

/** Estado de la actualización de la app, igual en web y escritorio. */
export type UpdateStatus =
  /** Esta build no puede actualizarse (desarrollo o ejecutable sin empaquetar). */
  | { state: "unsupported" }
  | { state: "idle" }
  | { state: "checking" }
  | { state: "up-to-date" }
  | { state: "downloading"; percent: number }
  | { state: "ready"; version: string | null; applyMode: UpdateApplyMode; installError?: string }
  | { state: "error"; message: string };

export interface UpdateSnapshot {
  /** Etiqueta legible de la versión en uso. Vacía mientras no se conoce. */
  currentVersion: string;
  status: UpdateStatus;
}

/**
 * Busca y aplica versiones nuevas de la app. Cada entorno decide de dónde salen
 * (despliegue web o releases de GitHub); la UI solo lee el snapshot.
 */
export interface AppUpdater {
  getSnapshot(): UpdateSnapshot;
  /**
   * Avisa de cada cambio de snapshot. En web, las comprobaciones periódicas solo
   * corren mientras haya alguien suscrito.
   */
  subscribe(listener: () => void): () => void;
  /** Busca una versión nueva. No lanza: los fallos acaban en `status.state === "error"`. */
  check(): Promise<void>;
  /**
   * Aplica la versión `ready` según su `applyMode`. Antes de recargar o reiniciar espera a que
   * terminen los guardados pendientes (`Platform.leaveGuard`).
   *
   * - `"unsaved-changes"`: los guardados no terminaron a tiempo y la app sigue abierta. Pasa
   *   `discardUnsavedChanges` para aplicarla igualmente. En web nunca ocurre: se recarga y el
   *   navegador pregunta por su cuenta si quedan cambios sin confirmar.
   * - `"not-ready"`: no hay una versión lista; no hace nada.
   */
  apply(options?: { discardUnsavedChanges?: boolean }): Promise<UpdateApplyResult>;
}

export type UpdateApplyResult = "applied" | "unsaved-changes" | "not-ready";

/** Contenedor observable mínimo para implementar `AppUpdater`. */
export function createUpdateStore(initial: UpdateSnapshot) {
  let snapshot = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => snapshot,
    set(next: Partial<UpdateSnapshot>) {
      snapshot = { ...snapshot, ...next };
      for (const listener of listeners) listener();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    get listenerCount() {
      return listeners.size;
    },
  };
}
