import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalQuery } from "./_generated/server";
import { fetchLinkPreview } from "./lib/unfurl";

export const getUrl = internalQuery({
  args: { elementId: v.id("elements") },
  handler: async (ctx, { elementId }) => {
    const el = await ctx.db.get(elementId);
    return el?.payload.kind === "link" ? el.payload.url : null;
  },
});

/**
 * Descarga título, descripción y miniatura de un enlace y los guarda en el elemento.
 * Se programa desde `elements.create`; el resultado llega a todos los clientes por la suscripción.
 */
export const unfurl = internalAction({
  args: { elementId: v.id("elements") },
  handler: async (ctx, { elementId }) => {
    const url = await ctx.runQuery(internal.links.getUrl, { elementId });
    if (!url) return;
    const preview = await fetchLinkPreview(url).catch(() => ({
      url,
      title: null,
      description: null,
      siteName: null,
      imageUrl: null,
      faviconUrl: null,
    }));
    await ctx.runMutation(internal.elements.applyLinkPreview, { id: elementId, preview });
  },
});
