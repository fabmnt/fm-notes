import { TRASH_RETENTION_MS } from "@fm-notes/core";
import { internal } from "./_generated/api";
import { internalMutation, type MutationCtx, mutation } from "./_generated/server";
import { deleteElement, deleteNotePermanently } from "./lib/elements";

const ELEMENT_BATCH_SIZE = 100;
const NOTE_BATCH_SIZE = 50;

async function purgeBatch(ctx: MutationCtx, cutoff: number) {
  const expiredElements = await ctx.db
    .query("elements")
    .withIndex("by_deletedAt", (q) => q.gte("deletedAt", 0).lte("deletedAt", cutoff))
    .take(ELEMENT_BATCH_SIZE);

  for (const el of expiredElements) {
    await deleteElement(ctx, el);
  }

  const expiredNotes = await ctx.db
    .query("notes")
    .withIndex("by_deletedAt", (q) => q.gte("deletedAt", 0).lte("deletedAt", cutoff))
    .take(NOTE_BATCH_SIZE);

  for (const note of expiredNotes) {
    await deleteNotePermanently(ctx, note._id);
  }

  return {
    deletedElements: expiredElements.length,
    deletedNotes: expiredNotes.length,
    hasMore:
      expiredElements.length === ELEMENT_BATCH_SIZE || expiredNotes.length === NOTE_BATCH_SIZE,
  };
}

/** Elimina definitivamente notas y elementos que llevan más de 30 días en la papelera. */
export const purgeExpired = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - TRASH_RETENTION_MS;
    const result = await purgeBatch(ctx, cutoff);
    if (result.hasMore) {
      await ctx.scheduler.runAfter(0, internal.trash.purgeExpired, {});
    }
    return result;
  },
});

/** Continúa el vaciado de la papelera si superó un lote en una sola transacción. */
export const emptyContinuation = internalMutation({
  args: {},
  handler: async (ctx) => {
    const result = await purgeBatch(ctx, Date.now());
    if (result.hasMore) {
      await ctx.scheduler.runAfter(0, internal.trash.emptyContinuation, {});
    }
    return result;
  },
});

/** Vacía la papelera eliminando definitivamente todas las notas y elementos enviados a ella. */
export const empty = mutation({
  args: {},
  handler: async (ctx) => {
    const result = await purgeBatch(ctx, Date.now());
    if (result.hasMore) {
      await ctx.scheduler.runAfter(0, internal.trash.emptyContinuation, {});
    }
    return result;
  },
});
