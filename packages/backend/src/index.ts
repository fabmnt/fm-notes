import type { FunctionReturnType } from "convex/server";
import { api } from "../convex/_generated/api";

export type { Doc, Id } from "../convex/_generated/dataModel";
/** Referencias tipadas a todas las funciones públicas de Convex. */
export { api };

/** Elemento tal como lo reciben los clientes (documento + URL de su archivo). */
export type ElementView = FunctionReturnType<typeof api.elements.byNote>[number];

/** Resumen ligero por nota para filtrar y mostrar metadatos en Inicio. */
export type NoteHomeMeta = FunctionReturnType<typeof api.notes.homeMeta>[number];
