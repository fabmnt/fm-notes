import { normalizeTagName, pickColor } from "@fm-notes/core";
import { v } from "convex/values";
import { type MutationCtx, mutation, query } from "./_generated/server";
import { patchElement } from "./lib/elements";

async function findTagByNameInsensitive(ctx: MutationCtx, cleanName: string) {
  const target = cleanName.toLowerCase();
  const tags = await ctx.db.query("tags").withIndex("by_name").collect();
  return tags.find((t) => t.name.toLowerCase() === target) ?? null;
}

export const list = query({
  args: {},
  handler: (ctx) => ctx.db.query("tags").withIndex("by_name").collect(),
});

/** Crea una nueva etiqueta validando nombre único (sin distinguir mayúsculas). */
export const create = mutation({
  args: { name: v.string(), color: v.optional(v.string()) },
  handler: async (ctx, { name, color }) => {
    const clean = normalizeTagName(name);
    if (!clean) throw new Error("El nombre de la etiqueta es obligatorio.");
    const existing = await findTagByNameInsensitive(ctx, clean);
    if (existing) throw new Error("Ya existe una etiqueta con ese nombre.");
    return await ctx.db.insert("tags", {
      name: clean,
      color: color?.trim() || pickColor(clean),
    });
  },
});

/** Actualiza el nombre y/o color de una etiqueta existente. */
export const update = mutation({
  args: { id: v.id("tags"), name: v.string(), color: v.string() },
  handler: async (ctx, { id, name, color }) => {
    const current = await ctx.db.get(id);
    if (!current) throw new Error("Etiqueta no encontrada.");
    const clean = normalizeTagName(name);
    if (!clean) throw new Error("El nombre de la etiqueta es obligatorio.");
    const existing = await findTagByNameInsensitive(ctx, clean);
    if (existing && existing._id !== id) {
      throw new Error("Ya existe una etiqueta con ese nombre.");
    }
    await ctx.db.patch(id, { name: clean, color: color.trim() || current.color });
  },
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
