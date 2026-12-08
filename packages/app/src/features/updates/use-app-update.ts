import { useSyncExternalStore } from "react";
import { usePlatform } from "../../providers/platform";

/** Estado de actualización del entorno actual (web o escritorio). Para aplicarla: `useApplyUpdate`. */
export function useAppUpdate() {
  const { updates } = usePlatform();
  const snapshot = useSyncExternalStore(updates.subscribe, updates.getSnapshot);
  return { ...snapshot, check: updates.check };
}
