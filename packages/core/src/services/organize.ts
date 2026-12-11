import type { ElementAction, ElementPayload, ElementStatus } from "../models/element";

interface Organizable {
  status: ElementStatus;
  tagIds: readonly string[];
}

/** Recalcula el estado a partir de las etiquetas, respetando el archivado explícito. */
export function deriveStatus(el: Organizable): ElementStatus {
  if (el.status === "archived") return "archived";
  return el.tagIds.length > 0 ? "organized" : "inbox";
}

/** ¿Cuenta como tarea? Cualquier elemento marcado como tarea o una lista de tareas. */
export function isElementTask(el: { action: ElementAction; payload: ElementPayload }): boolean {
  return el.action !== null || el.payload.kind === "todo";
}

/** ¿Tiene trabajo abierto sin importar si está archivado? */
export function hasPendingWork(el: { action: ElementAction; payload: ElementPayload }): boolean {
  if (el.action && !el.action.done) return true;
  return el.payload.kind === "todo" && el.payload.items.some((i) => !i.done);
}

/** ¿Cuenta como pendiente? Un to-do con ítems abiertos o un elemento marcado como tarea. */
export function isPending(el: {
  status: ElementStatus;
  action: ElementAction;
  payload: ElementPayload;
  deletedAt?: number;
}): boolean {
  if (el.deletedAt !== undefined) return false;
  if (el.status === "archived") return false;
  return hasPendingWork(el);
}

/** Alterna un id en una lista sin duplicados. */
export const toggleIn = <T>(list: readonly T[], id: T): T[] =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

/** Orden fraccional: inserta entre dos posiciones sin renumerar. */
export function orderBetween(before?: number, after?: number): number {
  if (before === undefined && after === undefined) return 1;
  if (before === undefined) return (after as number) - 1;
  if (after === undefined) return before + 1;
  return (before + after) / 2;
}

/** Texto plano indexable para búsqueda, independiente del tipo. */
export function searchableText(p: ElementPayload): string {
  switch (p.kind) {
    case "text":
      return p.plain;
    case "link":
      return [p.title, p.description, p.siteName, p.url].filter(Boolean).join(" ");
    case "todo":
      return p.items.map((i) => i.text).join(" ");
    case "table":
      return [
        ...p.columns.map((c) => c.name),
        ...p.rows.flatMap((r) => Object.values(r.cells)),
      ].join(" ");
    case "media":
      return `${p.fileName} ${p.caption}`;
    case "audio":
      return p.transcript ?? "";
    case "drawing":
      return "";
  }
}
