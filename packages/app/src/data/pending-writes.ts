import { flushDebouncedCalls } from "@fm-notes/elements";
import type { ConvexReactClient } from "convex/react";

/**
 * Envía ya los guardados que esperan a que el usuario deje de escribir y espera a que Convex
 * confirme todas las mutaciones en vuelo. Rechaza si algún guardado falla. No tiene tiempo
 * límite: quien la usa (el `LeaveGuard`) decide cuánto esperar.
 */
export async function settlePendingWrites(convex: ConvexReactClient): Promise<void> {
  await Promise.all(flushDebouncedCalls());
  await waitForInflightRequests(convex);
}

function waitForInflightRequests(convex: ConvexReactClient): Promise<void> {
  return new Promise((resolve) => {
    const unsubscribe = convex.subscribeToConnectionState(({ hasInflightRequests }) => {
      if (hasInflightRequests) return;
      unsubscribe();
      resolve();
    });
    if (convex.connectionState().hasInflightRequests) return;
    unsubscribe();
    resolve();
  });
}
