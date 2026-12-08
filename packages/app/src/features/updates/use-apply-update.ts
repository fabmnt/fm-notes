import { useState } from "react";
import { usePlatform } from "../../providers/platform";

/** `confirm-discard`: hay cambios que no se pudieron guardar y se pregunta antes de perderlos. */
export type ApplyStep = "idle" | "saving" | "confirm-discard";

/** Aplica la versión lista esperando a los guardados pendientes. */
export function useApplyUpdate() {
  const { updates } = usePlatform();
  const [step, setStep] = useState<ApplyStep>("idle");

  async function apply({ discardUnsavedChanges = false } = {}) {
    setStep("saving");
    const result = await updates.apply({ discardUnsavedChanges });
    setStep(result === "unsaved-changes" ? "confirm-discard" : "idle");
  }

  return { step, apply, cancel: () => setStep("idle") };
}
