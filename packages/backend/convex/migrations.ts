import { textPayloadFromImageMedia } from "@fm-notes/core";
import { paginationOptsValidator } from "convex/server";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { patchElement } from "./lib/elements";

/**
 * Convierte los elementos multimedia de imagen (formato anterior: una imagen por
 * elemento) en elementos de texto con la imagen incrustada, para poder añadirles texto.
 * Conserva id, orden, etiquetas y tarea. Se ejecuta a mano y procesa por lotes:
 * `npx convex run migrations:mediaImagesToText '{"paginationOpts":{"numItems":100,"cursor":null}}'`
 */
export const mediaImagesToText = internalMutation({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const page = await ctx.db.query("elements").paginate(paginationOpts);
    let converted = 0;
    for (const el of page.page) {
      if (el.payload.kind !== "media" || !el.payload.mimeType.startsWith("image/")) continue;
      await patchElement(ctx, el._id, { payload: textPayloadFromImageMedia(el.payload) });
      converted++;
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.migrations.mediaImagesToText, {
        paginationOpts: { numItems: paginationOpts.numItems, cursor: page.continueCursor },
      });
    }
    return { converted, isDone: page.isDone };
  },
});
