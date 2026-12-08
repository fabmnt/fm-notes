import { v } from "convex/values";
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

export const get = query({
  args: { id: v.id("notes") },
  handler: (ctx, { id }) => ctx.db.get(id),
});

export const create = mutation({
  args: { title: v.optional(v.string()) },
  handler: (ctx, { title = "" }) =>
    ctx.db.insert("notes", { title, pinned: false, archived: false, updatedAt: Date.now() }),
});

export const rename = mutation({
  args: { id: v.id("notes"), title: v.string() },
  handler: (ctx, { id, title }) => ctx.db.patch(id, { title, updatedAt: Date.now() }),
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
