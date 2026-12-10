import { createContext, type RefObject, useContext, useLayoutEffect, useRef } from "react";

const STORAGE_KEY = "fm-notes:scroll-positions";
const MAX_STORED_KEYS = 100;
const RESTORE_MAX_FRAMES = 6;

const MainScrollContext = createContext<RefObject<HTMLElement | null> | null>(null);

export const MainScrollProvider = MainScrollContext.Provider;

/** Devuelve la referencia al contenedor `<main>` con scroll de `AppShell`. */
export function useMainScrollRef(): RefObject<HTMLElement | null> {
  const ctx = useContext(MainScrollContext);
  const fallback = useRef<HTMLElement | null>(null);
  return ctx ?? fallback;
}

let memoryCache: Map<string, number> | null = null;

function loadCache(): Map<string, number> {
  if (memoryCache) return memoryCache;
  memoryCache = new Map();
  if (typeof window === "undefined") return memoryCache;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return memoryCache;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return memoryCache;
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "number" && Number.isFinite(v) && v >= 0) {
        memoryCache.set(k, v);
      }
    }
  } catch {
    // Modo privado o sessionStorage bloqueado: funciona solo en memoria.
  }
  return memoryCache;
}

function persistCache(cache: Map<string, number>) {
  if (typeof window === "undefined") return;
  try {
    const serialized: Record<string, number> = {};
    for (const [k, v] of cache) serialized[k] = v;
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(serialized));
  } catch {
    // Ignora errores de cuota o modo privado.
  }
}

/** Devuelve el scroll vertical guardado para una vista o nota. */
export function getSavedScroll(key: string): number {
  return loadCache().get(key) ?? 0;
}

/** Guarda el scroll vertical asociado a una vista o nota (con límite LRU). */
export function saveScroll(key: string, scrollTop: number): void {
  const value = Math.max(0, Math.round(scrollTop));
  const cache = loadCache();
  cache.delete(key);
  cache.set(key, value);
  while (cache.size > MAX_STORED_KEYS) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
  persistCache(cache);
}

/**
 * Restaura y recuerda el scroll vertical de un contenedor con scroll.
 * Todo el ciclo (restaurar, escuchar y limpiar) corre en `useLayoutEffect` para que
 * al cambiar de clave o vista el listener anterior se retire antes del nuevo `scrollTop`.
 */
export function useRememberScroll(
  ref: RefObject<HTMLElement | null>,
  key: string | null,
  ready = true,
) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !key || !ready) return;

    const targetTop = getSavedScroll(key);
    let restoring = true;
    let restoreRafId: number | null = null;
    let saveRafId: number | null = null;
    let pendingTop: number | null = null;
    let frames = 0;

    el.scrollTop = targetTop;

    const stopRestore = () => {
      if (restoreRafId !== null) {
        cancelAnimationFrame(restoreRafId);
        restoreRafId = null;
      }
      restoring = false;
      el.removeEventListener("wheel", stopRestore);
      el.removeEventListener("touchstart", stopRestore);
      el.removeEventListener("pointerdown", stopRestore);
    };

    if (targetTop === 0 || Math.abs(el.scrollTop - targetTop) <= 1) {
      restoring = false;
    } else {
      el.addEventListener("wheel", stopRestore, { passive: true });
      el.addEventListener("touchstart", stopRestore, { passive: true });
      el.addEventListener("pointerdown", stopRestore, { passive: true });

      const attempt = () => {
        el.scrollTop = targetTop;
        frames++;
        if (Math.abs(el.scrollTop - targetTop) <= 1 || frames >= RESTORE_MAX_FRAMES) {
          stopRestore();
          return;
        }
        restoreRafId = requestAnimationFrame(attempt);
      };
      restoreRafId = requestAnimationFrame(attempt);
    }

    const flushSave = () => {
      if (saveRafId !== null) {
        cancelAnimationFrame(saveRafId);
        saveRafId = null;
      }
      if (pendingTop !== null) {
        saveScroll(key, pendingTop);
        pendingTop = null;
      }
    };

    const onScroll = () => {
      if (restoring) return;
      if (getComputedStyle(el).overflowY === "hidden") return;
      pendingTop = el.scrollTop;
      if (saveRafId === null) {
        saveRafId = requestAnimationFrame(() => {
          saveRafId = null;
          if (pendingTop !== null) {
            saveScroll(key, pendingTop);
            pendingTop = null;
          }
        });
      }
    };

    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      stopRestore();
      flushSave();
    };
  }, [ref, key, ready]);
}
