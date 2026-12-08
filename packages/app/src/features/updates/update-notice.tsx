import { Button } from "@fm-notes/ui";
import { Sparkles, X } from "lucide-react";
import { useState } from "react";
import { applyLabel, readyHint, readyTitle } from "./update-copy";
import { useAppUpdate } from "./use-app-update";

/** Aviso flotante cuando hay una versión lista. Al cerrarlo, la acción sigue en la barra lateral. */
export function UpdateNotice() {
  const { status, apply } = useAppUpdate();
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);

  if (status.state !== "ready") return null;
  const versionKey = status.version ?? "";
  if (dismissedVersion === versionKey) return null;

  return (
    <section
      aria-label="Actualización disponible"
      className="fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-20 flex items-start gap-3 rounded-card border border-border bg-surface p-3 shadow-lg md:inset-x-auto md:right-4 md:bottom-4 md:w-80"
    >
      <Sparkles className="mt-0.5 size-4 shrink-0 text-accent" />
      <div className="min-w-0 flex-1 space-y-2">
        <div>
          <p className="text-sm font-medium">{readyTitle(status)}</p>
          <p className="text-xs text-ink-muted">{readyHint(status)}</p>
        </div>
        <Button variant="primary" onClick={() => void apply()}>
          {applyLabel[status.applyMode]}
        </Button>
      </div>
      <button
        type="button"
        aria-label="Cerrar aviso"
        title="Cerrar aviso"
        onClick={() => setDismissedVersion(versionKey)}
        className="rounded p-1 text-ink-muted transition hover:bg-surface-muted hover:text-ink"
      >
        <X className="size-3.5" />
      </button>
    </section>
  );
}
