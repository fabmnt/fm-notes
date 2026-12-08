import { type Infer, v } from "convex/values";

/**
 * Contenido de cada tipo de elemento, definido con validadores de Convex.
 * Son la única fuente de verdad: el esquema de `@fm-notes/backend` los usa
 * para validar en servidor y los tipos TypeScript se derivan de aquí.
 * Añadir un tipo = un validador aquí + su vista en `@fm-notes/elements`.
 */

const nullableString = v.union(v.string(), v.null());

/** Texto enriquecido. `doc` es JSON de ProseMirror (TipTap); `plain` alimenta la búsqueda. */
export const textPayload = v.object({
  kind: v.literal("text"),
  doc: v.any(),
  plain: v.string(),
});

/** Imagen, video o archivo guardado en el storage de Convex. */
export const mediaPayload = v.object({
  kind: v.literal("media"),
  storageId: v.id("_storage"),
  mimeType: v.string(),
  fileName: v.string(),
  size: v.number(),
  caption: v.string(),
});

/** Dibujo estilo Excalidraw: escena serializada. */
export const drawingPayload = v.object({
  kind: v.literal("drawing"),
  scene: v.any(),
});

/** Enlace web; los metadatos los rellena el servidor (acción `links.unfurl`). */
export const linkPayload = v.object({
  kind: v.literal("link"),
  url: v.string(),
  title: nullableString,
  description: nullableString,
  siteName: nullableString,
  imageUrl: nullableString,
  faviconUrl: nullableString,
  fetchedAt: v.union(v.number(), v.null()),
});

export const todoItem = v.object({ id: v.string(), text: v.string(), done: v.boolean() });
export type TodoItem = Infer<typeof todoItem>;

/** Lista de tareas (checklist). */
export const todoPayload = v.object({
  kind: v.literal("todo"),
  items: v.array(todoItem),
});

/** Tabla simple de texto. */
export const tablePayload = v.object({
  kind: v.literal("table"),
  columns: v.array(v.object({ id: v.string(), name: v.string() })),
  rows: v.array(v.object({ id: v.string(), cells: v.record(v.string(), v.string()) })),
});

/** Nota de voz o audio importado. */
export const audioPayload = v.object({
  kind: v.literal("audio"),
  storageId: v.id("_storage"),
  mimeType: v.string(),
  durationMs: v.number(),
  transcript: nullableString,
});

export const elementPayload = v.union(
  textPayload,
  mediaPayload,
  drawingPayload,
  linkPayload,
  todoPayload,
  tablePayload,
  audioPayload,
);
export type ElementPayload = Infer<typeof elementPayload>;
export type ElementKind = ElementPayload["kind"];
export type PayloadOf<K extends ElementKind> = Extract<ElementPayload, { kind: K }>;

export const ELEMENT_KINDS = [
  "text",
  "media",
  "drawing",
  "link",
  "todo",
  "table",
  "audio",
] as const satisfies readonly ElementKind[];

/**
 * - `inbox`: capturado, sin clasificar.
 * - `organized`: tiene al menos una idea o etiqueta.
 * - `archived`: fuera de la vista principal.
 */
export const elementStatus = v.union(
  v.literal("inbox"),
  v.literal("organized"),
  v.literal("archived"),
);
export type ElementStatus = Infer<typeof elementStatus>;

/** Cualquier elemento puede convertirse en tarea pendiente, no solo los to-dos. */
export const elementAction = v.union(
  v.null(),
  v.object({ done: v.boolean(), dueAt: v.union(v.number(), v.null()) }),
);
export type ElementAction = Infer<typeof elementAction>;
