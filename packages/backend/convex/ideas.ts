import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { patchElement } from "./lib/elements";

export const list = query({
  args: {},
  handler: (ctx) => ctx.db.query("ideas").withIndex("by_updated").order("desc").collect(),
});

export const get = query({
  args: { id: v.id("ideas") },
  handler: (ctx, { id }) => ctx.db.get(id),
});

export const update = mutation({
  args: { id: v.id("ideas"), title: v.optional(v.string()), summary: v.optional(v.string()) },
  handler: (ctx, { id, ...patch }) => ctx.db.patch(id, { ...patch, updatedAt: Date.now() }),
});

/** Borra la idea y la quita de todos sus elementos. */
export const remove = mutation({
  args: { id: v.id("ideas") },
  handler: async (ctx, { id }) => {
    const links = await ctx.db
      .query("elementIdeas")
      .withIndex("by_idea", (q) => q.eq("ideaId", id))
      .collect();
    for (const link of links) {
      const el = await ctx.db.get(link.elementId);
      if (el) await patchElement(ctx, el._id, { ideaIds: el.ideaIds.filter((x) => x !== id) });
      await ctx.db.delete(link._id);
    }
    await ctx.db.delete(id);
  },
});
