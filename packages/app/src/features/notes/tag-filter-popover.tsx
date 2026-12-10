import type { Doc, Id } from "@fm-notes/backend";
import { cn } from "@fm-notes/ui";
import { Check, ChevronDown, Hash } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface TagFilterPopoverProps {
  tags: readonly Doc<"tags">[];
  selectedTagId: Id<"tags"> | null;
  onSelect: (tagId: Id<"tags"> | null) => void;
}

/** Botón compacto de filtro por etiqueta que despliega un popover con las etiquetas disponibles. */
export function TagFilterPopover({ tags, selectedTagId, onSelect }: TagFilterPopoverProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const selectedTag = selectedTagId ? (tags.find((t) => t._id === selectedTagId) ?? null) : null;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  const choose = (tagId: Id<"tags"> | null) => {
    onSelect(tagId);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={selectedTag ? `Etiqueta: ${selectedTag.name}` : "Filtrar por etiqueta"}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "inline-flex max-w-44 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition",
          selectedTag
            ? "border-accent/40 bg-accent/15 text-ink"
            : "border-border bg-surface text-ink-muted hover:bg-surface-muted hover:text-ink",
        )}
      >
        <Hash
          className="size-3.5 shrink-0"
          style={selectedTag ? { color: selectedTag.color } : undefined}
        />
        <span className="truncate">{selectedTag ? selectedTag.name : "Etiqueta"}</span>
        <ChevronDown className={cn("size-3.5 shrink-0 transition", open && "rotate-180")} />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Etiquetas disponibles"
          className="absolute top-full left-0 z-40 mt-1.5 max-h-64 min-w-48 overflow-y-auto rounded-lg border border-border bg-surface-elevated p-1 text-xs shadow-lg dark:shadow-black/50"
        >
          {tags.length === 0 ? (
            <p className="px-2.5 py-2 text-ink-muted">No hay etiquetas todavía.</p>
          ) : (
            <>
              <button
                type="button"
                role="menuitemradio"
                aria-checked={selectedTagId === null}
                onClick={() => choose(null)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left transition hover:bg-surface-muted",
                  selectedTagId === null ? "font-medium text-ink" : "text-ink-muted",
                )}
              >
                <span className="flex-1 truncate">Todas las etiquetas</span>
                {selectedTagId === null && <Check className="size-3.5 shrink-0 text-accent" />}
              </button>
              <div className="my-1 border-t border-border" />
              {tags.map((tag) => {
                const active = selectedTagId === tag._id;
                return (
                  <button
                    key={tag._id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    onClick={() => choose(active ? null : tag._id)}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left transition hover:bg-surface-muted",
                      active ? "bg-surface-muted/70 font-medium text-ink" : "text-ink",
                    )}
                  >
                    <Hash className="size-3.5 shrink-0" style={{ color: tag.color }} />
                    <span className="min-w-0 flex-1 truncate">{tag.name}</span>
                    {active && <Check className="size-3.5 shrink-0 text-accent" />}
                  </button>
                );
              })}
            </>
          )}
        </div>
      )}
    </div>
  );
}
