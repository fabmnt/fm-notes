import { api, type ElementView, type Id } from "@fm-notes/backend";
import type { ElementPayload } from "@fm-notes/core";
import type { OptimisticLocalStore } from "convex/browser";
import { useMutation } from "convex/react";
import type { FunctionReference } from "convex/server";

/**
 * Mutaciones con actualización optimista: la UI cambia al instante y Convex
 * confirma (o revierte) en segundo plano. Imprescindible para inputs controlados
 * por datos del servidor (títulos, celdas de tabla, checklists).
 */

type ElementListQuery = FunctionReference<"query", "public", never, ElementView[]>;

function patchInQuery<Q extends FunctionReference<"query">>(
  store: OptimisticLocalStore,
  query: Q,
  id: Id<"elements">,
  patch: (el: ElementView) => ElementView,
) {
  for (const { args, value } of store.getAllQueries(query)) {
    const list = value as ElementView[] | undefined;
    if (list)
      store.setQuery(query, args, list.map((el) => (el._id === id ? patch(el) : el)) as never);
  }
}

function patchElementEverywhere(
  store: OptimisticLocalStore,
  id: Id<"elements">,
  patch: (el: ElementView) => ElementView,
) {
  const queries: ElementListQuery[] = [
    api.elements.byNote as unknown as ElementListQuery,
    api.elements.byIdea as unknown as ElementListQuery,
    api.elements.byTag as unknown as ElementListQuery,
    api.elements.pending as unknown as ElementListQuery,
    api.elements.search as unknown as ElementListQuery,
  ];
  for (const q of queries) patchInQuery(store, q, id, patch);
}

export const useUpdatePayload = () =>
  useMutation(api.elements.updatePayload).withOptimisticUpdate((store, { id, payload }) =>
    patchElementEverywhere(store, id, (el) => ({ ...el, payload: payload as ElementPayload })),
  );

export const useCompleteTask = () =>
  useMutation(api.elements.completeTask).withOptimisticUpdate((store, { id, done }) =>
    patchElementEverywhere(store, id, (el) =>
      el.action ? { ...el, action: { ...el.action, done } } : el,
    ),
  );

export const useRenameNote = () =>
  useMutation(api.notes.rename).withOptimisticUpdate((store, { id, title }) => {
    const note = store.getQuery(api.notes.get, { id });
    if (note) store.setQuery(api.notes.get, { id }, { ...note, title });
    const list = store.getQuery(api.notes.list, {});
    if (list)
      store.setQuery(
        api.notes.list,
        {},
        list.map((n) => (n._id === id ? { ...n, title } : n)),
      );
  });

export const useUpdateIdea = () =>
  useMutation(api.ideas.update).withOptimisticUpdate((store, { id, ...patch }) => {
    const idea = store.getQuery(api.ideas.get, { id });
    if (idea) store.setQuery(api.ideas.get, { id }, { ...idea, ...patch });
  });
