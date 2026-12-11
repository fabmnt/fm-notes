import { deriveStatus, imageStorageIds, isPending, searchableText } from "@fm-notes/core";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

type ElementFields = Omit<Doc<"elements">, "_id" | "_creationTime">;

/** Recalcula los campos derivados. Toda escritura de elementos pasa por aquí. */
export function withDerived(
  el: Omit<ElementFields, "pending" | "searchText" | "updatedAt">,
): ElementFields {
  const status = deriveStatus(el);
  const next: ElementFields = {
    ...el,
    status,
    pending: isPending({ ...el, status }),
    searchText: searchableText(el.payload),
    updatedAt: Date.now(),
  };
  if (next.deletedAt === undefined) delete next.deletedAt;
  return next;
}

export async function patchElement(
  ctx: MutationCtx,
  id: Id<"elements">,
  patch: Partial<
    Pick<ElementFields, "payload" | "status" | "action" | "tagIds" | "order" | "deletedAt">
  >,
) {
  const current = await ctx.db.get(id);
  if (!current) throw new Error("Elemento no encontrado");
  const { _id, _creationTime, ideaIds: _legacyIdeaIds, ...rest } = current;
  await ctx.db.replace(id, withDerived({ ...rest, ...patch }));
  return current;
}

/** Id del archivo principal del elemento (media/audio), para resolver su URL. */
export const storageIdOf = (el: Doc<"elements">): Id<"_storage"> | null =>
  el.payload.kind === "media" || el.payload.kind === "audio" ? el.payload.storageId : null;

/**
 * Ids de las imágenes incrustadas en un texto. El documento de TipTap no tiene
 * validador estricto, así que se descartan los ids que no son de `_storage`.
 */
function embeddedImageIds(ctx: QueryCtx, el: Doc<"elements">): Id<"_storage">[] {
  if (el.payload.kind !== "text") return [];
  return imageStorageIds(el.payload.doc)
    .map((id) => ctx.db.system.normalizeId("_storage", id))
    .filter((id) => id !== null);
}

/** Todos los archivos que pertenecen al elemento: el principal y las imágenes incrustadas. */
const ownedStorageIds = (ctx: QueryCtx, el: Doc<"elements">): Id<"_storage">[] => {
  const main = storageIdOf(el);
  return main ? [main] : embeddedImageIds(ctx, el);
};

/**
 * Lo que reciben los clientes: el documento + la URL de su archivo principal
 * (`fileUrl`) y las URLs de sus imágenes incrustadas por id de storage (`fileUrls`).
 */
export async function present(ctx: QueryCtx, el: Doc<"elements">) {
  const sid = storageIdOf(el);
  const fileUrls: Record<string, string> = {};
  for (const id of embeddedImageIds(ctx, el)) {
    const url = await ctx.storage.getUrl(id);
    if (url) fileUrls[id] = url;
  }
  return { ...el, fileUrl: sid ? await ctx.storage.getUrl(sid) : null, fileUrls };
}

export const presentAll = (ctx: QueryCtx, els: Doc<"elements">[]) =>
  Promise.all(els.map((el) => present(ctx, el)));

/** Borra un elemento con sus relaciones y su archivo. */
export async function deleteElement(ctx: MutationCtx, el: Doc<"elements">) {
  const links = await ctx.db
    .query("elementTags")
    .withIndex("by_element", (q) => q.eq("elementId", el._id))
    .collect();
  for (const link of links) await ctx.db.delete(link._id);
  for (const sid of ownedStorageIds(ctx, el)) {
    // Un archivo ya borrado (p. ej. imagen duplicada en otra copia) no debe impedir borrar el elemento.
    if (await ctx.db.system.get("_storage", sid)) await ctx.storage.delete(sid);
  }
  await ctx.db.delete(el._id);
}

/** Borra definitivamente una nota junto con todos sus elementos, relaciones y archivos. */
export async function deleteNotePermanently(ctx: MutationCtx, noteId: Id<"notes">) {
  const elements = await ctx.db
    .query("elements")
    .withIndex("by_note_order", (q) => q.eq("noteId", noteId))
    .collect();
  for (const el of elements) await deleteElement(ctx, el);
  const note = await ctx.db.get(noteId);
  if (note) await ctx.db.delete(noteId);
}
