import { elementAction, elementPayload, elementStatus } from "@fm-notes/core";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * Modelo persistido. `_id` y `_creationTime` los pone Convex.
 * Cambios de esquema: Convex valida los documentos existentes al desplegar,
 * así que un campo nuevo entra como `v.optional(...)` y se migra después.
 */
export default defineSchema({
  /** Una nota es un inbox: no guarda contenido propio, solo agrupa elementos. */
  notes: defineTable({
    title: v.string(),
    pinned: v.boolean(),
    archived: v.boolean(),
    /** Si está finalizada. Ausente en documentos previos equivale a pendiente (`false`). */
    done: v.optional(v.boolean()),
    /** Timestamp de envío a papelera; ausente si la nota está activa o archivada. */
    deletedAt: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index("by_archived_updated", ["archived", "updatedAt"])
    .index("by_deletedAt", ["deletedAt"]),

  elements: defineTable({
    noteId: v.id("notes"),
    /** Orden fraccional dentro de la nota. */
    order: v.number(),
    status: elementStatus,
    action: elementAction,
    payload: elementPayload,
    /** Copia desnormalizada para pintar chips sin joins; la verdad está en la tabla puente. */
    tagIds: v.array(v.id("tags")),
    /** Campo legado opcional para compatibilidad con documentos existentes en Convex. */
    ideaIds: v.optional(v.array(v.string())),
    /** Derivados, recalculados en cada escritura (ver lib/elements.ts). */
    pending: v.boolean(),
    searchText: v.string(),
    /** Timestamp de envío a papelera; ausente si el elemento está activo o archivado. */
    deletedAt: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index("by_note_order", ["noteId", "order"])
    .index("by_pending_updated", ["pending", "updatedAt"])
    .index("by_status_updated", ["status", "updatedAt"])
    .index("by_deletedAt", ["deletedAt"])
    .searchIndex("search_text", { searchField: "searchText", filterFields: ["status"] }),

  /** Tabla puente: permite consultar por etiqueta con índice. */
  elementTags: defineTable({ elementId: v.id("elements"), tagId: v.id("tags") })
    .index("by_tag", ["tagId"])
    .index("by_element", ["elementId"]),

  tags: defineTable({
    name: v.string(),
    color: v.string(),
  }).index("by_name", ["name"]),
});
