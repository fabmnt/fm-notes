import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { deleteNotePermanently } from "./lib/elements";

export const list = query({
  args: {},
  handler: async (ctx) => {
    const notes = await ctx.db
      .query("notes")
      .withIndex("by_archived_updated", (q) => q.eq("archived", false))
      .order("desc")
      .collect();
    return notes.filter((n) => n.deletedAt === undefined);
  },
});

/** Notas archivadas, de la más reciente a la más antigua. */
export const archived = query({
  args: {},
  handler: async (ctx) => {
    const notes = await ctx.db
      .query("notes")
      .withIndex("by_archived_updated", (q) => q.eq("archived", true))
      .order("desc")
      .take(200);
    return notes.filter((n) => n.deletedAt === undefined);
  },
});

/** Notas en la papelera, de la más recientemente eliminada a la más antigua. */
export const trashed = query({
  args: {},
  handler: (ctx) =>
    ctx.db
      .query("notes")
      .withIndex("by_deletedAt", (q) => q.gte("deletedAt", 0))
      .order("desc")
      .take(200),
});

/** Resumen ligero por nota para la vista de notas (etiquetas heredadas de sus elementos y conteos). */
export const homeMeta = query({
  args: {},
  handler: async (ctx) => {
    const [activeNotes, archivedNotes] = await Promise.all([
      ctx.db
        .query("notes")
        .withIndex("by_archived_updated", (q) => q.eq("archived", false))
        .order("desc")
        .collect(),
      ctx.db
        .query("notes")
        .withIndex("by_archived_updated", (q) => q.eq("archived", true))
        .order("desc")
        .take(200),
    ]);
    const allNotes = [...activeNotes, ...archivedNotes].filter((n) => n.deletedAt === undefined);
    return Promise.all(
      allNotes.map(async (note) => {
        const tagSet = new Set<Id<"tags">>();
        let elementCount = 0;
        let pendingCount = 0;
        for await (const el of ctx.db
          .query("elements")
          .withIndex("by_note_order", (q) => q.eq("noteId", note._id))) {
          if (el.deletedAt !== undefined) continue;
          if (!note.archived && el.status === "archived") continue;
          elementCount++;
          for (const tagId of el.tagIds) tagSet.add(tagId);
          if (el.pending) pendingCount++;
        }
        return {
          noteId: note._id,
          tagIds: [...tagSet],
          elementCount,
          pendingCount,
        };
      }),
    );
  },
});

export const get = query({
  args: { id: v.id("notes") },
  handler: (ctx, { id }) => ctx.db.get(id),
});

export const create = mutation({
  args: { title: v.optional(v.string()) },
  handler: (ctx, { title = "" }) =>
    ctx.db.insert("notes", {
      title,
      pinned: false,
      archived: false,
      done: false,
      updatedAt: Date.now(),
    }),
});

export const rename = mutation({
  args: { id: v.id("notes"), title: v.string() },
  handler: (ctx, { id, title }) => ctx.db.patch(id, { title, updatedAt: Date.now() }),
});

export const setDone = mutation({
  args: { id: v.id("notes"), done: v.boolean() },
  handler: (ctx, { id, done }) => ctx.db.patch(id, { done, updatedAt: Date.now() }),
});

export const setArchived = mutation({
  args: { id: v.id("notes"), archived: v.boolean() },
  handler: (ctx, { id, archived }) => ctx.db.patch(id, { archived, updatedAt: Date.now() }),
});

/** Mueve la nota a la papelera (se eliminará automáticamente tras 30 días). */
export const remove = mutation({
  args: { id: v.id("notes") },
  handler: async (ctx, { id }) => {
    const note = await ctx.db.get(id);
    if (!note || note.deletedAt !== undefined) return;
    const now = Date.now();
    await ctx.db.patch(id, { deletedAt: now, updatedAt: now });
  },
});

/** Restaura una nota desde la papelera. */
export const restore = mutation({
  args: { id: v.id("notes") },
  handler: async (ctx, { id }) => {
    const note = await ctx.db.get(id);
    if (!note || note.deletedAt === undefined) return;
    await ctx.db.patch(id, { deletedAt: undefined, updatedAt: Date.now() });
  },
});

/** Borra definitivamente la nota y todos sus elementos (con relaciones y archivos). */
export const permanentRemove = mutation({
  args: { id: v.id("notes") },
  handler: async (ctx, { id }) => {
    await deleteNotePermanently(ctx, id);
  },
});
