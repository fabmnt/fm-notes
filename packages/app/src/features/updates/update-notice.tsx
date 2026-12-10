import { Sparkles, X } from "lucide-react";
import { useState } from "react";
import { ApplyUpdateControl } from "./apply-update-control";
import { readyHint, readyTitle } from "./update-copy";
import { useAppUpdate } from "./use-app-update";

/** Aviso flotante bajo la cabecera para mantener estable el área de edición. */
export function UpdateNotice() {
  const { status } = useAppUpdate();
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);

  if (status.state !== "ready") return null;
  const versionKey = status.version ?? "";
  if (dismissedVersion === versionKey) return null;

  return (
    <section
      aria-label="Actualización disponible"
      className="absolute inset-x-3 top-16 z-20 flex max-h-[40%] items-start gap-3 overflow-y-auto rounded-card border border-border bg-surface p-3 shadow-lg md:right-4 md:left-auto md:w-80"
    >
      <Sparkles className="mt-0.5 size-4 shrink-0 text-accent" />
      <div className="min-w-0 flex-1 space-y-2">
        <div>
          <p className="text-sm font-medium">{readyTitle(status)}</p>
          <p className="text-xs text-ink-muted">{readyHint(status)}</p>
          {status.installError && (
            <details className="mt-1 text-xs text-ink-muted">
              <summary className="cursor-pointer select-none hover:text-ink">Ver detalle</summary>
              <p className="mt-1 break-words rounded bg-surface-muted px-2 py-1 font-mono text-[11px]">
                {status.installError}
              </p>
            </details>
          )}
        </div>
        <ApplyUpdateControl applyMode={status.applyMode} />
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
