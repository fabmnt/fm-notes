const DEFAULT_TIMEOUT_MS = 5000;

/**
 * Trabajo que debe terminar antes de recargar o cerrar la app (por ejemplo, guardar cambios
 * pendientes). La app registra las tareas; quien va a salir llama a `settle()`.
 */
export interface LeaveGuard {
  /** Añade una tarea. Devuelve la función que la quita. */
  register(task: () => Promise<void>): () => void;
  /**
   * Ejecuta todas las tareas en paralelo. Resuelve `true` si todas terminan bien antes del
   * tiempo límite y `false` si alguna falla o tarda más. Nunca lanza.
   */
  settle(): Promise<boolean>;
}

export function createLeaveGuard({ timeoutMs = DEFAULT_TIMEOUT_MS } = {}): LeaveGuard {
  const tasks = new Set<() => Promise<void>>();

  return {
    register(task) {
      tasks.add(task);
      return () => {
        tasks.delete(task);
      };
    },
    async settle() {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timedOut = new Promise<false>((resolve) => {
        timer = setTimeout(() => resolve(false), timeoutMs);
      });
      const allDone = Promise.all([...tasks].map((task) => task())).then(
        () => true,
        () => false,
      );
      try {
        return await Promise.race([allDone, timedOut]);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
