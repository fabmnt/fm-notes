import { useEffect, useMemo, useRef } from "react";

/** Devuelve una versión con debounce de `fn` que siempre usa la última referencia. */
export function useDebouncedCallback<A extends unknown[]>(fn: (...args: A) => void, ms = 400) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return useMemo(
    () =>
      (...args: A) => {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => fnRef.current(...args), ms);
      },
    [ms],
  );
}
