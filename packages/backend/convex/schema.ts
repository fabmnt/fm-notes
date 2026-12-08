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
    updatedAt: v.number(),
  }).index("by_archived_updated", ["archived", "updatedAt"]),

  elements: defineTable({
    noteId: v.id("notes"),
    /** Orden fraccional dentro de la nota. */
    order: v.number(),
    status: elementStatus,
    action: elementAction,
    payload: elementPayload,
    /** Copias desnormalizadas para pintar chips sin joins; la verdad está en las tablas puente. */
    tagIds: v.array(v.id("tags")),
    ideaIds: v.array(v.id("ideas")),
    /** Derivados, recalculados en cada escritura (ver lib/elements.ts). */
    pending: v.boolean(),
    searchText: v.string(),
    updatedAt: v.number(),
  })
    .index("by_note_order", ["noteId", "order"])
    .index("by_pending_updated", ["pending", "updatedAt"])
    .searchIndex("search_text", { searchField: "searchText", filterFields: ["status"] }),

  /** Tablas puente: permiten consultar por etiqueta o idea con índice. */
  elementTags: defineTable({ elementId: v.id("elements"), tagId: v.id("tags") })
    .index("by_tag", ["tagId"])
    .index("by_element", ["elementId"]),
  elementIdeas: defineTable({ elementId: v.id("elements"), ideaId: v.id("ideas") })
    .index("by_idea", ["ideaId"])
    .index("by_element", ["elementId"]),

  ideas: defineTable({
    title: v.string(),
    summary: v.string(),
    color: v.string(),
    updatedAt: v.number(),
  }).index("by_updated", ["updatedAt"]),

  tags: defineTable({
    name: v.string(),
    color: v.string(),
  }).index("by_name", ["name"]),
});
