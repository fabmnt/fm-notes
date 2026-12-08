import { useEffect, useMemo, useRef } from "react";
import { debounce } from "./debounce";

/**
 * Devuelve una versión con debounce de `fn` que siempre usa la última referencia.
 * La llamada pendiente se descarta al desmontar y se ejecuta con `flushDebouncedCalls()`.
 */
export function useDebouncedCallback<A extends unknown[]>(fn: (...args: A) => unknown, ms = 400) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const debounced = useMemo(() => debounce((...args: A) => fnRef.current(...args), ms), [ms]);
  useEffect(() => debounced.cancel, [debounced]);
  return debounced.call;
}
