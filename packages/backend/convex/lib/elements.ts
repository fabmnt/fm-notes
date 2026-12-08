import { deriveStatus, isPending, searchableText } from "@fm-notes/core";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

type ElementFields = Omit<Doc<"elements">, "_id" | "_creationTime">;

/** Recalcula los campos derivados. Toda escritura de elementos pasa por aquí. */
export function withDerived(
  el: Omit<ElementFields, "pending" | "searchText" | "updatedAt">,
): ElementFields {
  const status = deriveStatus(el);
  return {
    ...el,
    status,
    pending: isPending({ ...el, status }),
    searchText: searchableText(el.payload),
    updatedAt: Date.now(),
  };
}

export async function patchElement(
  ctx: MutationCtx,
  id: Id<"elements">,
  patch: Partial<
    Pick<ElementFields, "payload" | "status" | "action" | "tagIds" | "ideaIds" | "order">
  >,
) {
  const current = await ctx.db.get(id);
  if (!current) throw new Error("Elemento no encontrado");
  const { _id, _creationTime, ...rest } = current;
  await ctx.db.replace(id, withDerived({ ...rest, ...patch }));
  return current;
}

/** Id de archivo asociado al elemento (media/audio), para resolver URL o borrarlo. */
export const storageIdOf = (el: Doc<"elements">): Id<"_storage"> | null =>
  el.payload.kind === "media" || el.payload.kind === "audio" ? el.payload.storageId : null;

/** Lo que reciben los clientes: el documento + la URL del archivo, si tiene. */
export async function present(ctx: QueryCtx, el: Doc<"elements">) {
  const sid = storageIdOf(el);
  return { ...el, fileUrl: sid ? await ctx.storage.getUrl(sid) : null };
}

export const presentAll = (ctx: QueryCtx, els: Doc<"elements">[]) =>
  Promise.all(els.map((el) => present(ctx, el)));

/** Borra un elemento con sus relaciones y su archivo. */
export async function deleteElement(ctx: MutationCtx, el: Doc<"elements">) {
  for (const table of ["elementTags", "elementIdeas"] as const) {
    const links = await ctx.db
      .query(table)
      .withIndex("by_element", (q) => q.eq("elementId", el._id))
      .collect();
    for (const link of links) await ctx.db.delete(link._id);
  }
  const sid = storageIdOf(el);
  if (sid) await ctx.storage.delete(sid);
  await ctx.db.delete(el._id);
}
