import type { Doc } from "@fm-notes/backend";
import { normalizeTagName, PALETTE, pickColor } from "@fm-notes/core";
import { Button, Chip, cn, Dialog, Input } from "@fm-notes/ui";
import { Check, X } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { useCreateTag, useUpdateTag } from "../../data/mutations";

interface TagDialogProps {
  open: boolean;
  /** Si se pasa una etiqueta, la modal edita esa etiqueta; si es `null`, crea una nueva. */
  tag: Doc<"tags"> | null;
  existingTags: readonly Doc<"tags">[];
  onClose: () => void;
}

/** Modal para crear o editar una etiqueta (nombre y color). */
export function TagDialog({ open, tag, existingTags, onClose }: TagDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      label={tag ? "Editar etiqueta" : "Nueva etiqueta"}
      className="w-full max-w-md bg-surface dark:bg-surface"
    >
      <TagDialogForm
        key={tag?._id ?? "new"}
        tag={tag}
        existingTags={existingTags}
        onClose={onClose}
      />
    </Dialog>
  );
}

function TagDialogForm({ tag, existingTags, onClose }: Omit<TagDialogProps, "open">) {
  const createTag = useCreateTag();
  const updateTag = useUpdateTag();
  const [name, setName] = useState(tag?.name ?? "");
  const [customColor, setCustomColor] = useState<string | null>(tag?.color ?? null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const cleanName = normalizeTagName(name);
  const activeColor = customColor ?? (cleanName ? pickColor(cleanName) : PALETTE[0]);

  useEffect(() => {
    const frameId = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frameId);
  }, []);

  const duplicate = existingTags.some(
    (t) => t.name.toLowerCase() === cleanName.toLowerCase() && t._id !== tag?._id,
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    if (!cleanName) {
      setError("Escribe un nombre para la etiqueta.");
      return;
    }
    if (duplicate) {
      setError("Ya existe una etiqueta con ese nombre.");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      if (tag) {
        await updateTag({ id: tag._id, name: cleanName, color: activeColor });
      } else {
        await createTag({ name: cleanName, color: activeColor });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la etiqueta.");
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 p-5">
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-ink">
          {tag ? "Editar etiqueta" : "Nueva etiqueta"}
        </h2>
        <button
          type="button"
          aria-label="Cerrar"
          title="Cerrar (Esc)"
          onClick={onClose}
          className="rounded p-1 text-ink-muted transition hover:bg-surface-muted hover:text-ink"
        >
          <X className="size-4" />
        </button>
      </header>

      <div className="space-y-1.5">
        <label htmlFor="tag-dialog-name" className="block text-xs font-medium text-ink-muted">
          Nombre
        </label>
        <Input
          ref={inputRef}
          id="tag-dialog-name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError(null);
          }}
          placeholder="trabajo, ideas, urgente..."
          maxLength={60}
          disabled={submitting}
        />
      </div>

      <div className="space-y-2">
        <span className="block text-xs font-medium text-ink-muted">Color</span>
        <fieldset
          aria-label="Color de la etiqueta"
          className="flex flex-wrap items-center gap-2 border-0 p-0"
        >
          {PALETTE.map((swatch) => {
            const selected = activeColor.toLowerCase() === swatch.toLowerCase();
            return (
              <button
                key={swatch}
                type="button"
                aria-pressed={selected}
                aria-label={`Color ${swatch}`}
                disabled={submitting}
                onClick={() => setCustomColor(swatch)}
                className={cn(
                  "flex size-7 items-center justify-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                  selected
                    ? "scale-110 ring-2 ring-ink/60 ring-offset-2 ring-offset-surface"
                    : "hover:scale-105",
                )}
                style={{ backgroundColor: swatch }}
              >
                {selected && <Check className="size-3.5 text-white" />}
              </button>
            );
          })}
        </fieldset>
      </div>

      <div className="flex items-center gap-2 rounded-lg border border-border/70 bg-surface-muted/50 px-3 py-2 text-xs text-ink-muted">
        <span>Vista previa:</span>
        <Chip color={activeColor}>#{cleanName || "etiqueta"}</Chip>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-500">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <Button variant="outline" onClick={onClose} disabled={submitting}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" disabled={!cleanName || submitting}>
          {submitting ? "Guardando…" : tag ? "Guardar cambios" : "Crear etiqueta"}
        </Button>
      </div>
    </form>
  );
}
