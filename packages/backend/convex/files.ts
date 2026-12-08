import { mutation } from "./_generated/server";

/** URL temporal para subir un archivo (imagen, video, audio) al storage de Convex. */
export const generateUploadUrl = mutation({
  args: {},
  handler: (ctx) => ctx.storage.generateUploadUrl(),
});
