import { api, type ElementView, type Id } from "@fm-notes/backend";
import { useQuery } from "convex/react";
import {
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { isOptimisticId, useReorderElement } from "../../data/mutations";
import { ElementCard } from "./element-card";

interface DragState {
  activeId: Id<"elements">;
  fromIndex: number;
  dropIndex: number;
}

function findScrollParent(el: HTMLElement | null): HTMLElement | null {
  let curr = el?.parentElement ?? null;
  while (curr) {
    const { overflowY } = getComputedStyle(curr);
    if (/(auto|scroll)/.test(overflowY) && curr.scrollHeight > curr.clientHeight) {
      return curr;
    }
    curr = curr.parentElement;
  }
  return null;
}

/** Lista reutilizable por nota, etiqueta, búsqueda o pendientes. */
export function ElementList({
  elements,
  empty,
  variant = "card",
  reorderable = false,
  noteTitles,
  onOpenNote,
}: {
  elements: ElementView[] | undefined;
  empty: string;
  variant?: "card" | "note";
  reorderable?: boolean;
  noteTitles?: ReadonlyMap<Id<"notes">, string>;
  onOpenNote?: (noteId: Id<"notes">) => void;
}) {
  const tags = useQuery(api.tags.list);
  const reorderElement = useReorderElement();
  const listRef = useRef<HTMLDivElement>(null);
  const elementsRef = useRef(elements);
  elementsRef.current = elements;
  const cleanupRef = useRef<(() => void) | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);

  useEffect(() => () => cleanupRef.current?.(), []);

  const computeDropIndex = useCallback((clientY: number) => {
    const container = listRef.current;
    if (!container) return 0;
    const rows = container.querySelectorAll<HTMLElement>(":scope > [data-element-id]");
    for (let i = 0; i < rows.length; i++) {
      const rect = rows[i]?.getBoundingClientRect();
      if (!rect) continue;
      if (clientY < rect.top + rect.height / 2) return i;
    }
    return rows.length;
  }, []);

  const commitReorder = useCallback(
    (activeId: Id<"elements">, dropIndex: number) => {
      const list = elementsRef.current;
      if (!list || isOptimisticId(activeId)) return;
      const fromIndex = list.findIndex((item) => item._id === activeId);
      if (fromIndex === -1) return;
      if (dropIndex === fromIndex || dropIndex === fromIndex + 1) return;

      const without = list.filter((item) => item._id !== activeId);
      const targetIdx = Math.max(
        0,
        Math.min(without.length, dropIndex > fromIndex ? dropIndex - 1 : dropIndex),
      );

      let beforeId: Id<"elements"> | undefined;
      for (let i = targetIdx - 1; i >= 0; i--) {
        const candidate = without[i];
        if (candidate && !isOptimisticId(candidate._id)) {
          beforeId = candidate._id;
          break;
        }
      }

      let afterId: Id<"elements"> | undefined;
      for (let i = targetIdx; i < without.length; i++) {
        const candidate = without[i];
        if (candidate && !isOptimisticId(candidate._id)) {
          afterId = candidate._id;
          break;
        }
      }

      void reorderElement({ id: activeId, beforeId, afterId });
    },
    [reorderElement],
  );

  const handlePointerDown = useCallback(
    (e: PointerEvent<HTMLButtonElement>, activeId: Id<"elements">, fromIndex: number) => {
      if (!reorderable || isOptimisticId(activeId)) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;

      e.preventDefault();
      cleanupRef.current?.();

      const handle = e.currentTarget;
      const pointerId = e.pointerId;
      const startY = e.clientY;
      let lastClientY = e.clientY;
      let started = false;
      let currentDropIndex = fromIndex;
      let rafId: number | null = null;
      const scrollParent = findScrollParent(listRef.current);

      try {
        handle.setPointerCapture(pointerId);
      } catch {
        // Ignora si el navegador no soporta captura en este puntero.
      }

      const updateDrop = (clientY: number) => {
        const nextDrop = computeDropIndex(clientY);
        if (nextDrop !== currentDropIndex) {
          currentDropIndex = nextDrop;
          setDragState({ activeId, fromIndex, dropIndex: nextDrop });
        }
      };

      const stepAutoScroll = () => {
        if (!started) return;
        if (scrollParent) {
          const rect = scrollParent.getBoundingClientRect();
          const topEdge = 88;
          const bottomEdge = 148;
          if (lastClientY < rect.top + topEdge) {
            const ratio = Math.max(0, Math.min(1, (rect.top + topEdge - lastClientY) / topEdge));
            scrollParent.scrollTop -= Math.ceil(10 * ratio);
            updateDrop(lastClientY);
          } else if (lastClientY > rect.bottom - bottomEdge) {
            const ratio = Math.max(
              0,
              Math.min(1, (lastClientY - (rect.bottom - bottomEdge)) / bottomEdge),
            );
            scrollParent.scrollTop += Math.ceil(10 * ratio);
            updateDrop(lastClientY);
          }
        }
        rafId = requestAnimationFrame(stepAutoScroll);
      };

      const finish = (commit: boolean) => {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerCancel);
        window.removeEventListener("keydown", onKeyDown);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        try {
          if (handle.hasPointerCapture(pointerId)) {
            handle.releasePointerCapture(pointerId);
          }
        } catch {
          // Ignora si la captura ya se liberó.
        }
        cleanupRef.current = null;
        setDragState(null);
        if (commit && started) {
          commitReorder(activeId, currentDropIndex);
        }
      };

      const onPointerMove = (ev: globalThis.PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        lastClientY = ev.clientY;
        if (!started) {
          if (Math.abs(ev.clientY - startY) < 4) return;
          started = true;
          document.body.style.cursor = "grabbing";
          document.body.style.userSelect = "none";
          currentDropIndex = computeDropIndex(ev.clientY);
          setDragState({ activeId, fromIndex, dropIndex: currentDropIndex });
          rafId = requestAnimationFrame(stepAutoScroll);
          return;
        }
        updateDrop(ev.clientY);
      };

      const onPointerUp = (ev: globalThis.PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        finish(true);
      };

      const onPointerCancel = (ev: globalThis.PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        finish(false);
      };

      const onKeyDown = (ev: globalThis.KeyboardEvent) => {
        if (ev.key === "Escape") finish(false);
      };

      cleanupRef.current = () => finish(false);
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
      window.addEventListener("pointercancel", onPointerCancel);
      window.addEventListener("keydown", onKeyDown);
    },
    [commitReorder, computeDropIndex, reorderable],
  );

  const handleKeyReorder = useCallback(
    (e: KeyboardEvent<HTMLButtonElement>, activeId: Id<"elements">, index: number) => {
      const list = elementsRef.current;
      if (!reorderable || !list) return;
      if (e.key === "ArrowUp" && index > 0) {
        e.preventDefault();
        commitReorder(activeId, index - 1);
      } else if (e.key === "ArrowDown" && index < list.length - 1) {
        e.preventDefault();
        commitReorder(activeId, index + 2);
      }
    },
    [commitReorder, reorderable],
  );

  if (!elements || (!tags && elements.some((element) => element.tagIds.length > 0))) {
    return (
      <p role="status" className="py-12 text-center text-sm text-ink-muted">
        Cargando…
      </p>
    );
  }
  if (elements.length === 0)
    return <p className="py-12 text-center text-sm text-ink-muted">{empty}</p>;

  const showDropLine =
    dragState !== null &&
    dragState.dropIndex !== dragState.fromIndex &&
    dragState.dropIndex !== dragState.fromIndex + 1;

  return (
    <div ref={listRef} className={variant === "note" ? "space-y-1" : "space-y-3"}>
      {elements.map((el, index) => {
        const showTopIndicator = showDropLine && dragState.dropIndex === index;
        const showBottomIndicator =
          showDropLine && index === elements.length - 1 && dragState.dropIndex === elements.length;
        return (
          <div key={el._id} data-element-id={el._id} className="relative">
            {showTopIndicator && (
              <div className="pointer-events-none absolute inset-x-0 -top-0.5 z-10">
                <DropIndicator />
              </div>
            )}
            <ElementCard
              element={el}
              tags={tags ?? []}
              variant={variant}
              noteTitle={noteTitles?.get(el.noteId)}
              onOpenNote={onOpenNote}
              isDragging={dragState?.activeId === el._id}
              isAnyDragging={dragState !== null}
              dragHandleProps={
                reorderable && elements.length > 1
                  ? {
                      onPointerDown: (e) => handlePointerDown(e, el._id, index),
                      onKeyDown: (e) => handleKeyReorder(e, el._id, index),
                    }
                  : undefined
              }
            />
            {showBottomIndicator && (
              <div className="pointer-events-none absolute inset-x-0 -bottom-0.5 z-10">
                <DropIndicator />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function DropIndicator() {
  return (
    <div aria-hidden className="flex w-full items-center">
      <span className="size-2 shrink-0 rounded-full bg-accent" />
      <span className="h-0.5 flex-1 rounded-full bg-accent" />
    </div>
  );
}
