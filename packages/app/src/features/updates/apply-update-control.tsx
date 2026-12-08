import type { UpdateApplyMode } from "@fm-notes/platform";
import { cn } from "@fm-notes/ui";
import { Download, LoaderCircle } from "lucide-react";
import { applyLabel } from "./update-copy";
import { useApplyUpdate } from "./use-apply-update";

interface ApplyUpdateControlProps {
  applyMode: UpdateApplyMode;
  /** Versión pequeña para el pie de la barra lateral. */
  compact?: boolean;
}

/** Botón para aplicar la actualización, con la espera de guardados y su confirmación. */
export function ApplyUpdateControl({ applyMode, compact = false }: ApplyUpdateControlProps) {
  const { step, apply, cancel } = useApplyUpdate();
  const buttonClass = compact ? "gap-1 px-2 py-1 text-xs" : "gap-2 px-3 py-1.5 text-sm";

  if (step === "confirm-discard") {
    return (
      <div role="alert" className="w-full space-y-2 text-xs">
        <p className="text-ink">
          Hay cambios que no se pudieron guardar. Si actualizas ahora, se perderán.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void apply({ discardUnsavedChanges: true })}
            className="rounded-lg bg-red-500 px-2 py-1 font-medium text-white transition hover:bg-red-600"
          >
            Actualizar igualmente
          </button>
          <button
            type="button"
            onClick={cancel}
            className="rounded-lg px-2 py-1 font-medium text-ink-muted transition hover:bg-surface-muted hover:text-ink"
          >
            Cancelar
          </button>
        </div>
      </div>
    );
  }

  const isSaving = step === "saving";
  return (
    <button
      type="button"
      disabled={isSaving}
      onClick={() => void apply()}
      className={cn(
        "inline-flex shrink-0 items-center rounded-lg bg-accent font-medium text-white transition hover:opacity-90 disabled:opacity-70",
        buttonClass,
      )}
    >
      {isSaving ? (
        <LoaderCircle className="size-3.5 animate-spin" />
      ) : (
        compact && <Download className="size-3.5" />
      )}
      {isSaving ? "Guardando cambios…" : applyLabel[applyMode]}
    </button>
  );
}
