import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { patchElement } from "./lib/elements";

export const list = query({
  args: {},
  handler: (ctx) => ctx.db.query("tags").withIndex("by_name").collect(),
});

/** Borra la etiqueta y la quita de todos sus elementos. */
export const remove = mutation({
  args: { id: v.id("tags") },
  handler: async (ctx, { id }) => {
    const links = await ctx.db
      .query("elementTags")
      .withIndex("by_tag", (q) => q.eq("tagId", id))
      .collect();
    for (const link of links) {
      const el = await ctx.db.get(link.elementId);
      if (el) await patchElement(ctx, el._id, { tagIds: el.tagIds.filter((x) => x !== id) });
      await ctx.db.delete(link._id);
    }
    await ctx.db.delete(id);
  },
});
