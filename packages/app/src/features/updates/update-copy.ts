import type { UpdateApplyMode, UpdateStatus } from "@fm-notes/platform";

type ReadyStatus = Extract<UpdateStatus, { state: "ready" }>;

export const applyLabel: Record<UpdateApplyMode, string> = {
  reload: "Recargar",
  restart: "Reiniciar",
  "manual-restart": "Cerrar app",
};

const applyHint: Record<UpdateApplyMode, string> = {
  reload: "Recarga la página para usarla.",
  restart: "Ya está descargada. Reinicia la app para instalarla.",
  "manual-restart":
    "Ya está descargada, pero esta sesión no permite pedir permisos de instalación. Cierra y vuelve a abrir la app para instalarla.",
};

export function readyTitle({ version }: ReadyStatus): string {
  return version ? `Nueva versión disponible: ${version}` : "Nueva versión disponible";
}

export function readyHint({ applyMode, installError }: ReadyStatus): string {
  if (applyMode === "manual-restart") return applyHint[applyMode];
  if (installError !== undefined)
    return "No se pudo instalar la actualización. Intenta reiniciar de nuevo.";
  return applyHint[applyMode];
}
