import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { deleteElement } from "./lib/elements";

export const list = query({
  args: {},
  handler: (ctx) =>
    ctx.db
      .query("notes")
      .withIndex("by_archived_updated", (q) => q.eq("archived", false))
      .order("desc")
      .collect(),
});

/** Notas archivadas, de la más reciente a la más antigua. */
export const archived = query({
  args: {},
  handler: (ctx) =>
    ctx.db
      .query("notes")
      .withIndex("by_archived_updated", (q) => q.eq("archived", true))
      .order("desc")
      .take(200),
});

/** Resumen ligero por nota para el inicio (etiquetas heredadas de sus elementos y conteos). */
export const homeMeta = query({
  args: {},
  handler: async (ctx) => {
    const [activeNotes, archivedNotes] = await Promise.all([
      ctx.db
        .query("notes")
        .withIndex("by_archived_updated", (q) => q.eq("archived", false))
        .order("desc")
        .take(200),
      ctx.db
        .query("notes")
        .withIndex("by_archived_updated", (q) => q.eq("archived", true))
        .order("desc")
        .take(200),
    ]);
    const allNotes = [...activeNotes, ...archivedNotes];
    return Promise.all(
      allNotes.map(async (note) => {
        const els = await ctx.db
          .query("elements")
          .withIndex("by_note_order", (q) => q.eq("noteId", note._id))
          .take(500);
        const relevant = note.archived ? els : els.filter((el) => el.status !== "archived");
        const tagSet = new Set<Id<"tags">>();
        let pendingCount = 0;
        for (const el of relevant) {
          for (const tagId of el.tagIds) tagSet.add(tagId);
          if (el.pending) pendingCount++;
        }
        return {
          noteId: note._id,
          tagIds: [...tagSet],
          elementCount: relevant.length,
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

/** Borra la nota y todos sus elementos (con relaciones y archivos). */
export const remove = mutation({
  args: { id: v.id("notes") },
  handler: async (ctx, { id }) => {
    const elements = await ctx.db
      .query("elements")
      .withIndex("by_note_order", (q) => q.eq("noteId", id))
      .collect();
    for (const el of elements) await deleteElement(ctx, el);
    await ctx.db.delete(id);
  },
});
