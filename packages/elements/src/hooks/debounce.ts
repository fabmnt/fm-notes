export interface Debounced<A extends unknown[]> {
  /** Programa `fn` con estos argumentos y descarta la llamada pendiente anterior. */
  call(...args: A): void;
  /** Descarta la llamada pendiente sin ejecutarla. */
  cancel(): void;
}

/** Llamadas programadas de todas las instancias, para poder ejecutarlas antes de salir de la app. */
const pendingCalls = new Set<() => unknown>();

export function debounce<A extends unknown[]>(
  fn: (...args: A) => unknown,
  ms: number,
): Debounced<A> {
  let pending: { timer: ReturnType<typeof setTimeout>; run: () => unknown } | null = null;

  function cancel() {
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingCalls.delete(pending.run);
    pending = null;
  }

  return {
    call(...args) {
      cancel();
      const run = () => {
        cancel();
        return fn(...args);
      };
      pending = { timer: setTimeout(run, ms), run };
      pendingCalls.add(run);
    },
    cancel,
  };
}

/**
 * Ejecuta ya todas las llamadas con debounce pendientes (por ejemplo, guardados que esperan a
 * que el usuario deje de escribir). Devuelve lo que devolvió cada una, como sus promesas.
 */
export function flushDebouncedCalls(): unknown[] {
  return [...pendingCalls].map((run) => run());
}
