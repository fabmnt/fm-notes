import type { Doc, Id } from "@fm-notes/backend";
import { normalizeTagName } from "@fm-notes/core";
import { cn } from "@fm-notes/ui";
import { Hash, Plus } from "lucide-react";
import { type KeyboardEvent, type RefObject, useMemo, useRef, useState } from "react";
import { isOptimisticId } from "../../data/mutations";

interface TagPickerInputProps {
  /** Todas las etiquetas existentes. */
  allTags: readonly Doc<"tags">[];
  /** Etiquetas ya asignadas al elemento actual. */
  assignedTagIds: readonly Id<"tags">[];
  onSelectExisting: (tagId: Id<"tags">) => void;
  onAddByName: (name: string) => void;
  onDismiss?: () => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  pill?: boolean;
}

type Option = { kind: "existing"; tag: Doc<"tags"> } | { kind: "create"; name: string };

/**
 * Campo compacto para asignar etiquetas a un elemento: sugiere etiquetas existentes
 * y crea la etiqueta al instante si el nombre escrito no existe todavía.
 */
export function TagPickerInput({
  allTags,
  assignedTagIds,
  onSelectExisting,
  onAddByName,
  onDismiss,
  inputRef,
  pill = false,
}: TagPickerInputProps) {
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);

  const clean = normalizeTagName(draft);
  const lowerClean = clean.toLowerCase();

  const options = useMemo<Option[]>(() => {
    const available = allTags.filter((t) => !assignedTagIds.includes(t._id));
    const filtered = lowerClean
      ? available.filter((t) => t.name.toLowerCase().includes(lowerClean))
      : available;

    const list: Option[] = filtered.slice(0, 8).map((tag) => ({ kind: "existing", tag }));
    const exactMatchExists = allTags.some((t) => t.name.toLowerCase() === lowerClean);
    if (clean && !exactMatchExists) {
      list.push({ kind: "create", name: clean });
    }
    return list;
  }, [allTags, assignedTagIds, clean, lowerClean]);

  const commitOption = (option: Option) => {
    if (option.kind === "existing") {
      if (isOptimisticId(option.tag._id)) {
        onAddByName(option.tag.name);
      } else {
        onSelectExisting(option.tag._id);
      }
    } else {
      onAddByName(option.name);
    }
    setDraft("");
    setOpen(false);
    setHighlightIndex(-1);
    onDismiss?.();
  };

  const submitCurrent = () => {
    if (!clean) return;
    const exactExisting = allTags.find((t) => t.name.toLowerCase() === lowerClean);
    if (exactExisting) {
      if (!assignedTagIds.includes(exactExisting._id)) {
        if (isOptimisticId(exactExisting._id)) {
          onAddByName(exactExisting.name);
        } else {
          onSelectExisting(exactExisting._id);
        }
      }
    } else {
      onAddByName(clean);
    }
    setDraft("");
    setOpen(false);
    setHighlightIndex(-1);
    onDismiss?.();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setDraft("");
      setOpen(false);
      setHighlightIndex(-1);
      onDismiss?.();
      return;
    }
    if (e.key === "ArrowDown" && options.length > 0) {
      e.preventDefault();
      setOpen(true);
      setHighlightIndex((i) => (i + 1) % options.length);
      return;
    }
    if (e.key === "ArrowUp" && options.length > 0) {
      e.preventDefault();
      setOpen(true);
      setHighlightIndex((i) => (i <= 0 ? options.length - 1 : i - 1));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const highlighted = highlightIndex >= 0 ? options[highlightIndex] : undefined;
      if (open && highlighted) {
        commitOption(highlighted);
      } else {
        submitCurrent();
      }
    }
  };

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <div
        className={cn(
          "flex items-center gap-1 text-xs text-ink-muted",
          pill && "rounded-full border border-border bg-surface px-2 py-0.5",
        )}
      >
        <Hash className="size-3 shrink-0" />
        <input
          ref={inputRef}
          value={draft}
          aria-label="Asignar etiqueta"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setDraft(e.target.value);
            setHighlightIndex(-1);
            setOpen(true);
          }}
          onBlur={(e) => {
            if (containerRef.current?.contains(e.relatedTarget as Node | null)) return;
            setOpen(false);
            if (!draft.trim()) onDismiss?.();
          }}
          onKeyDown={handleKeyDown}
          placeholder="etiqueta"
          className="w-28 bg-transparent text-ink outline-none placeholder:text-ink-muted"
        />
      </div>

      {open && options.length > 0 && (
        <div
          role="listbox"
          aria-label="Sugerencias de etiquetas"
          className="absolute bottom-full left-0 z-40 mb-1 max-h-48 min-w-44 overflow-y-auto rounded-lg border border-border bg-surface-elevated p-1 text-xs shadow-lg dark:shadow-black/50"
        >
          {options.map((opt, idx) => {
            const active = idx === highlightIndex;
            if (opt.kind === "existing") {
              return (
                <button
                  key={opt.tag._id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => commitOption(opt)}
                  onMouseEnter={() => setHighlightIndex(idx)}
                  className={cn(
                    "flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-ink transition",
                    active ? "bg-surface-muted" : "hover:bg-surface-muted",
                  )}
                >
                  <Hash className="size-3 shrink-0" style={{ color: opt.tag.color }} />
                  <span className="truncate">{opt.tag.name}</span>
                </button>
              );
            }
            return (
              <button
                key={`create-${opt.name}`}
                type="button"
                role="option"
                aria-selected={active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => commitOption(opt)}
                onMouseEnter={() => setHighlightIndex(idx)}
                className={cn(
                  "flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left font-medium text-accent transition",
                  active ? "bg-surface-muted" : "hover:bg-surface-muted",
                )}
              >
                <Plus className="size-3 shrink-0" />
                <span className="truncate">Crear &ldquo;#{opt.name}&rdquo;</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
