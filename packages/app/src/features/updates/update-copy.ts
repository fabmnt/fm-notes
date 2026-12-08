import type { UpdateApplyMode, UpdateStatus } from "@fm-notes/platform";

type ReadyStatus = Extract<UpdateStatus, { state: "ready" }>;

export const applyLabel: Record<UpdateApplyMode, string> = {
  reload: "Recargar",
  restart: "Reiniciar",
  download: "Descargar",
};

const applyHint: Record<UpdateApplyMode, string> = {
  reload: "Recarga la página para usarla.",
  restart: "Ya está descargada. Reinicia la app para instalarla.",
  download: "Descárgala desde GitHub e instálala.",
};

export function readyTitle({ version }: ReadyStatus): string {
  return version ? `Nueva versión disponible: ${version}` : "Nueva versión disponible";
}

export function readyHint({ applyMode }: ReadyStatus): string {
  return applyHint[applyMode];
}
