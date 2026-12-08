import type { UpdateStatus } from "@fm-notes/platform";
import { cn } from "@fm-notes/ui";
import { Download, RefreshCw } from "lucide-react";
import { applyLabel } from "./update-copy";
import { useAppUpdate } from "./use-app-update";

/** Pie de la barra lateral: versión en uso y búsqueda manual de actualizaciones. */
export function VersionStatus() {
  const { currentVersion, status, check, apply } = useAppUpdate();

  if (status.state === "unsupported") {
    return <p className="px-2 text-xs text-ink-muted">Versión de desarrollo</p>;
  }

  const isBusy = status.state === "checking" || status.state === "downloading";
  const isReady = status.state === "ready";

  return (
    <div className="flex items-center gap-2 px-2 text-xs text-ink-muted">
      <div className="min-w-0 flex-1">
        <p className="truncate" title={currentVersion}>
          {currentVersion ? `Versión ${currentVersion}` : "Versión"}
        </p>
        <p
          role="status"
          className={cn("truncate", isReady && "font-medium text-accent")}
          title={status.state === "error" ? status.message : undefined}
        >
          {statusText(status)}
        </p>
      </div>
      {isReady ? (
        <button
          type="button"
          onClick={() => void apply()}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-accent px-2 py-1 font-medium text-white transition hover:opacity-90"
        >
          <Download className="size-3.5" />
          {applyLabel[status.applyMode]}
        </button>
      ) : (
        <button
          type="button"
          aria-label="Buscar actualizaciones"
          title="Buscar actualizaciones"
          disabled={isBusy}
          onClick={() => void check()}
          className="shrink-0 rounded-lg p-1.5 transition hover:bg-surface hover:text-ink disabled:opacity-50"
        >
          <RefreshCw className={cn("size-3.5", isBusy && "animate-spin")} />
        </button>
      )}
    </div>
  );
}

function statusText(status: UpdateStatus): string {
  switch (status.state) {
    case "checking":
      return "Buscando actualizaciones…";
    case "up-to-date":
      return "Tienes la última versión";
    case "downloading":
      return `Descargando actualización (${status.percent} %)`;
    case "ready":
      return "Versión nueva lista";
    case "error":
      return "No se pudo buscar actualizaciones";
    default:
      return "Buscar actualizaciones";
  }
}
