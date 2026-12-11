import {
  elementPayload,
  isElementTask,
  normalizeTagName,
  orderBetween,
  pickColor,
  toggleIn,
} from "@fm-notes/core";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  type MutationCtx,
  mutation,
  type QueryCtx,
  query,
} from "./_generated/server";
import { deleteElement, patchElement, presentAll, withDerived } from "./lib/elements";

async function filterVisibleElements(
  ctx: QueryCtx,
  els: Doc<"elements">[],
  options: { excludeArchivedNotes: boolean },
) {
  const nonTrashed = els.filter((el) => el.deletedAt === undefined);
  const uniqueNoteIds = [...new Set(nonTrashed.map((el) => el.noteId))];
  const notes = await Promise.all(uniqueNoteIds.map((id) => ctx.db.get(id)));
  const visibleNoteIds = new Set<Id<"notes">>();
  for (const note of notes) {
    if (!note || note.deletedAt !== undefined) continue;
    if (options.excludeArchivedNotes && note.archived) continue;
    visibleNoteIds.add(note._id);
  }
  return nonTrashed.filter((el) => visibleNoteIds.has(el.noteId));
}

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
      els.filter((e) => e.status !== "archived" && e.deletedAt === undefined),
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
    const els = (await Promise.all(links.map((l) => ctx.db.get(l.elementId)))).filter(
      (e): e is Doc<"elements"> =>
        e !== null && e.status !== "archived" && e.deletedAt === undefined,
    );
    return presentAll(ctx, await filterVisibleElements(ctx, els, { excludeArchivedNotes: true }));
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
    return presentAll(ctx, await filterVisibleElements(ctx, els, { excludeArchivedNotes: false }));
  },
});

const MAX_COMPLETED_TASKS = 200;

/** Todas las tareas activas (todas las pendientes + tareas finalizadas recientes). */
export const tasks = query({
  args: {},
  handler: async (ctx) => {
    const pendingEls = await ctx.db
      .query("elements")
      .withIndex("by_pending_updated", (q) => q.eq("pending", true))
      .order("desc")
      .collect();

    const seen = new Set<Id<"elements">>(pendingEls.map((el) => el._id));
    const completedTasks: Doc<"elements">[] = [];

    for (const status of ["inbox", "organized"] as const) {
      for await (const el of ctx.db
        .query("elements")
        .withIndex("by_status_updated", (q) => q.eq("status", status))
        .order("desc")) {
        if (el.deletedAt !== undefined || seen.has(el._id) || !isElementTask(el)) continue;
        seen.add(el._id);
        completedTasks.push(el);
        if (completedTasks.length >= MAX_COMPLETED_TASKS) break;
      }
      if (completedTasks.length >= MAX_COMPLETED_TASKS) break;
    }

    const combined = [...pendingEls, ...completedTasks].sort((a, b) => b.updatedAt - a.updatedAt);
    return presentAll(
      ctx,
      await filterVisibleElements(ctx, combined, { excludeArchivedNotes: false }),
    );
  },
});

/** Elementos archivados, del más reciente al más antiguo. */
export const archived = query({
  args: {},
  handler: async (ctx) => {
    const els = await ctx.db
      .query("elements")
      .withIndex("by_status_updated", (q) => q.eq("status", "archived"))
      .order("desc")
      .take(200);
    return presentAll(ctx, await filterVisibleElements(ctx, els, { excludeArchivedNotes: false }));
  },
});

/** Elementos en la papelera, del más recientemente eliminado al más antiguo. */
export const trashed = query({
  args: {},
  handler: async (ctx) => {
    const els = await ctx.db
      .query("elements")
      .withIndex("by_deletedAt", (q) => q.gte("deletedAt", 0))
      .order("desc")
      .take(200);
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
    const active = await filterVisibleElements(
      ctx,
      els.filter((e) => e.status !== "archived"),
      { excludeArchivedNotes: true },
    );
    return presentAll(ctx, active);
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
    const el = await patchElement(ctx, id, { payload });
    const note = await ctx.db.get(el.noteId);
    if (note && note.deletedAt === undefined) {
      await ctx.db.patch(note._id, { updatedAt: Date.now() });
    }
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

export const toggleTag = mutation({
  args: { id: v.id("elements"), tagId: v.id("tags") },
  handler: (ctx, { id, tagId }) => setTag(ctx, id, tagId),
});

/** Asigna una etiqueta por nombre, creándola si no existe (comparación sin distinguir mayúsculas). */
export const addTagByName = mutation({
  args: { id: v.id("elements"), name: v.string() },
  handler: async (ctx, { id, name }) => {
    const clean = normalizeTagName(name);
    if (!clean) return;
    const lower = clean.toLowerCase();
    const allTags = await ctx.db.query("tags").withIndex("by_name").collect();
    const existing = allTags.find((t) => t.name.toLowerCase() === lower);
    const tagId =
      existing?._id ?? (await ctx.db.insert("tags", { name: clean, color: pickColor(clean) }));
    const el = await ctx.db.get(id);
    if (el && !el.tagIds.includes(tagId)) await setTag(ctx, id, tagId);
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

export const unarchive = mutation({
  args: { id: v.id("elements") },
  handler: async (ctx, { id }) => {
    const el = await ctx.db.get(id);
    if (el?.status !== "archived") return;
    await patchElement(ctx, id, { status: el.tagIds.length > 0 ? "organized" : "inbox" });
  },
});

export const reorder = mutation({
  args: {
    id: v.id("elements"),
    beforeId: v.optional(v.id("elements")),
    afterId: v.optional(v.id("elements")),
  },
  handler: async (ctx, { id, beforeId, afterId }) => {
    const el = await ctx.db.get(id);
    if (!el) return;

    const before = beforeId ? await ctx.db.get(beforeId) : null;
    const after = afterId ? await ctx.db.get(afterId) : null;
    const validBefore = before && before.noteId === el.noteId ? before : null;
    const validAfter = after && after.noteId === el.noteId ? after : null;

    const nextOrder = orderBetween(validBefore?.order, validAfter?.order);
    const needsRebalance =
      validBefore !== null &&
      validAfter !== null &&
      (nextOrder === validBefore.order ||
        nextOrder === validAfter.order ||
        validAfter.order - validBefore.order < 1e-6);

    if (!needsRebalance) {
      await patchElement(ctx, id, { order: nextOrder });
      return;
    }

    const siblings = await ctx.db
      .query("elements")
      .withIndex("by_note_order", (q) => q.eq("noteId", el.noteId))
      .collect();
    const withoutEl = siblings.filter((item) => item._id !== id);
    let insertAt = withoutEl.length;
    if (validAfter) {
      const idx = withoutEl.findIndex((item) => item._id === validAfter._id);
      if (idx !== -1) insertAt = idx;
    } else if (validBefore) {
      const idx = withoutEl.findIndex((item) => item._id === validBefore._id);
      if (idx !== -1) insertAt = idx + 1;
    }
    const reordered = [...withoutEl.slice(0, insertAt), el, ...withoutEl.slice(insertAt)];
    for (let i = 0; i < reordered.length; i++) {
      const item = reordered[i];
      if (!item) continue;
      const targetOrder = i + 1;
      if (item.order !== targetOrder) {
        await patchElement(ctx, item._id, { order: targetOrder });
      }
    }
  },
});

/** Mueve el elemento a la papelera (se eliminará automáticamente tras 30 días). */
export const remove = mutation({
  args: { id: v.id("elements") },
  handler: async (ctx, { id }) => {
    const el = await ctx.db.get(id);
    if (!el || el.deletedAt !== undefined) return;
    const now = Date.now();
    await patchElement(ctx, id, { deletedAt: now });
    const note = await ctx.db.get(el.noteId);
    if (note && note.deletedAt === undefined) {
      await ctx.db.patch(note._id, { updatedAt: now });
    }
  },
});

/** Restaura un elemento desde la papelera (y su nota padre si también estaba en papelera). */
export const restore = mutation({
  args: { id: v.id("elements") },
  handler: async (ctx, { id }) => {
    const el = await ctx.db.get(id);
    if (!el || el.deletedAt === undefined) return;
    const note = await ctx.db.get(el.noteId);
    if (!note) throw new Error("La nota original ya no existe.");
    const now = Date.now();
    if (note.deletedAt !== undefined) {
      await ctx.db.patch(note._id, { deletedAt: undefined, updatedAt: now });
    } else {
      await ctx.db.patch(note._id, { updatedAt: now });
    }
    await patchElement(ctx, id, { deletedAt: undefined });
  },
});

/** Borra definitivamente el elemento, sus relaciones y sus archivos asociados. */
export const permanentRemove = mutation({
  args: { id: v.id("elements") },
  handler: async (ctx, { id }) => {
    const el = await ctx.db.get(id);
    if (el) await deleteElement(ctx, el);
  },
});
