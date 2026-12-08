import { elementPayload, orderBetween, pickColor, toggleIn } from "@fm-notes/core";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx, mutation, query } from "./_generated/server";
import { deleteElement, patchElement, presentAll, withDerived } from "./lib/elements";

// ---------- Consultas (reactivas: los clientes se actualizan solos) ----------

export const byNote = query({
  args: { noteId: v.id("notes") },
  handler: async (ctx, { noteId }) => {
    const els = await ctx.db
      .query("elements")
      .withIndex("by_note_order", (q) => q.eq("noteId", noteId))
      .collect();
    return presentAll(
      ctx,
      els.filter((e) => e.status !== "archived"),
    );
  },
});

export const byTag = query({
  args: { tagId: v.id("tags") },
  handler: async (ctx, { tagId }) => {
    const links = await ctx.db
      .query("elementTags")
      .withIndex("by_tag", (q) => q.eq("tagId", tagId))
      .collect();
    const els = await Promise.all(links.map((l) => ctx.db.get(l.elementId)));
    return presentAll(
      ctx,
      els.filter((e) => e !== null),
    );
  },
});

export const byIdea = query({
  args: { ideaId: v.id("ideas") },
  handler: async (ctx, { ideaId }) => {
    const links = await ctx.db
      .query("elementIdeas")
      .withIndex("by_idea", (q) => q.eq("ideaId", ideaId))
      .collect();
    const els = await Promise.all(links.map((l) => ctx.db.get(l.elementId)));
    return presentAll(
      ctx,
      els.filter((e) => e !== null),
    );
  },
});

/** To-dos abiertos y cualquier elemento marcado como tarea. */
export const pending = query({
  args: {},
  handler: async (ctx) => {
    const els = await ctx.db
      .query("elements")
      .withIndex("by_pending_updated", (q) => q.eq("pending", true))
      .order("desc")
      .collect();
    return presentAll(ctx, els);
  },
});

/** Búsqueda de texto completo sobre todos los tipos (texto, enlaces, tablas, to-dos…). */
export const search = query({
  args: { q: v.string() },
  handler: async (ctx, { q }) => {
    if (!q.trim()) return [];
    const els = await ctx.db
      .query("elements")
      .withSearchIndex("search_text", (s) => s.search("searchText", q))
      .take(50);
    return presentAll(
      ctx,
      els.filter((e) => e.status !== "archived"),
    );
  },
});

// ---------- Captura ----------

export const create = mutation({
  args: { noteId: v.id("notes"), payload: elementPayload },
  handler: async (ctx, { noteId, payload }) => {
    const last = await ctx.db
      .query("elements")
      .withIndex("by_note_order", (q) => q.eq("noteId", noteId))
      .order("desc")
      .first();
    const id = await ctx.db.insert(
      "elements",
      withDerived({
        noteId,
        order: orderBetween(last?.order),
        status: "inbox",
        action: null,
        tagIds: [],
        ideaIds: [],
        payload,
      }),
    );
    await ctx.db.patch(noteId, { updatedAt: Date.now() });
    // Los enlaces se enriquecen en servidor: sin CORS y una sola vez para todos los clientes.
    if (payload.kind === "link") {
      await ctx.scheduler.runAfter(0, internal.links.unfurl, { elementId: id });
    }
    return id;
  },
});

export const updatePayload = mutation({
  args: { id: v.id("elements"), payload: elementPayload },
  handler: async (ctx, { id, payload }) => {
    await patchElement(ctx, id, { payload });
  },
});

/** Escrito por la acción de previsualización de enlaces. */
export const applyLinkPreview = internalMutation({
  args: {
    id: v.id("elements"),
    preview: v.object({
      url: v.string(),
      title: v.union(v.string(), v.null()),
      description: v.union(v.string(), v.null()),
      siteName: v.union(v.string(), v.null()),
      imageUrl: v.union(v.string(), v.null()),
      faviconUrl: v.union(v.string(), v.null()),
    }),
  },
  handler: async (ctx, { id, preview }) => {
    const el = await ctx.db.get(id);
    if (el?.payload.kind !== "link") return;
    await patchElement(ctx, id, {
      payload: { ...el.payload, ...preview, url: el.payload.url, fetchedAt: Date.now() },
    });
  },
});

// ---------- Organización ----------

async function setTag(ctx: MutationCtx, elementId: Id<"elements">, tagId: Id<"tags">) {
  const el = await ctx.db.get(elementId);
  if (!el) throw new Error("Elemento no encontrado");
  const link = await ctx.db
    .query("elementTags")
    .withIndex("by_element", (q) => q.eq("elementId", elementId))
    .filter((q) => q.eq(q.field("tagId"), tagId))
    .first();
  if (link) await ctx.db.delete(link._id);
  else await ctx.db.insert("elementTags", { elementId, tagId });
  await patchElement(ctx, elementId, { tagIds: toggleIn(el.tagIds, tagId) });
}

async function setIdea(ctx: MutationCtx, elementId: Id<"elements">, ideaId: Id<"ideas">) {
  const el = await ctx.db.get(elementId);
  if (!el) throw new Error("Elemento no encontrado");
  const link = await ctx.db
    .query("elementIdeas")
    .withIndex("by_element", (q) => q.eq("elementId", elementId))
    .filter((q) => q.eq(q.field("ideaId"), ideaId))
    .first();
  if (link) await ctx.db.delete(link._id);
  else await ctx.db.insert("elementIdeas", { elementId, ideaId });
  await patchElement(ctx, elementId, { ideaIds: toggleIn(el.ideaIds, ideaId) });
}

export const toggleTag = mutation({
  args: { id: v.id("elements"), tagId: v.id("tags") },
  handler: (ctx, { id, tagId }) => setTag(ctx, id, tagId),
});

/** Asigna una etiqueta por nombre, creándola si no existe. */
export const addTagByName = mutation({
  args: { id: v.id("elements"), name: v.string() },
  handler: async (ctx, { id, name }) => {
    const clean = name.trim().replace(/^#/, "");
    if (!clean) return;
    const existing = await ctx.db
      .query("tags")
      .withIndex("by_name", (q) => q.eq("name", clean))
      .first();
    const tagId =
      existing?._id ?? (await ctx.db.insert("tags", { name: clean, color: pickColor(clean) }));
    const el = await ctx.db.get(id);
    if (el && !el.tagIds.includes(tagId)) await setTag(ctx, id, tagId);
  },
});

export const toggleIdea = mutation({
  args: { id: v.id("elements"), ideaId: v.id("ideas") },
  handler: (ctx, { id, ideaId }) => setIdea(ctx, id, ideaId),
});

/** Crea una idea nueva y le asigna el elemento. */
export const addToNewIdea = mutation({
  args: { id: v.id("elements"), title: v.string() },
  handler: async (ctx, { id, title }) => {
    const clean = title.trim();
    if (!clean) return;
    const ideaId = await ctx.db.insert("ideas", {
      title: clean,
      summary: "",
      color: pickColor(clean),
      updatedAt: Date.now(),
    });
    await setIdea(ctx, id, ideaId);
    return ideaId;
  },
});

export const toggleTask = mutation({
  args: { id: v.id("elements") },
  handler: async (ctx, { id }) => {
    const el = await ctx.db.get(id);
    if (!el) return;
    await patchElement(ctx, id, { action: el.action ? null : { done: false, dueAt: null } });
  },
});

export const completeTask = mutation({
  args: { id: v.id("elements"), done: v.boolean() },
  handler: async (ctx, { id, done }) => {
    const el = await ctx.db.get(id);
    if (!el?.action) return;
    await patchElement(ctx, id, { action: { ...el.action, done } });
  },
});

export const archive = mutation({
  args: { id: v.id("elements") },
  handler: (ctx, { id }) => patchElement(ctx, id, { status: "archived" }).then(() => undefined),
});

export const remove = mutation({
  args: { id: v.id("elements") },
  handler: async (ctx, { id }) => {
    const el = await ctx.db.get(id);
    if (el) await deleteElement(ctx, el);
  },
});
