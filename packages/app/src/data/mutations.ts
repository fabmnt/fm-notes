import { api, type Doc, type ElementView, type Id } from "@fm-notes/backend";
import {
  createId,
  deriveStatus,
  type ElementPayload,
  isElementTask,
  isPending,
  normalizeTagName,
  orderBetween,
  pickColor,
  searchableText,
  toggleIn,
} from "@fm-notes/core";
import type { OptimisticLocalStore } from "convex/browser";
import { useMutation } from "convex/react";
import type { FunctionReference } from "convex/server";

/**
 * Mutaciones con actualización optimista: la UI cambia al instante y Convex
 * confirma (o revierte) en segundo plano.
 */

const OPTIMISTIC_PREFIX = "opt_";

export const isOptimisticId = (id: string) => id.startsWith(OPTIMISTIC_PREFIX);

type ElementListQuery = FunctionReference<"query", "public", never, ElementView[]>;

const ALL_ELEMENT_QUERIES: ElementListQuery[] = [
  api.elements.byNote as unknown as ElementListQuery,
  api.elements.byTag as unknown as ElementListQuery,
  api.elements.pending as unknown as ElementListQuery,
  api.elements.tasks as unknown as ElementListQuery,
  api.elements.archived as unknown as ElementListQuery,
  api.elements.search as unknown as ElementListQuery,
];

function findElementInStore(
  store: OptimisticLocalStore,
  id: Id<"elements">,
): ElementView | undefined {
  for (const q of ALL_ELEMENT_QUERIES) {
    for (const { value } of store.getAllQueries(q)) {
      const list = value as ElementView[] | undefined;
      const found = list?.find((el) => el._id === id);
      if (found) return found;
    }
  }
  return undefined;
}

function patchInQueries(
  store: OptimisticLocalStore,
  queries: readonly ElementListQuery[],
  id: Id<"elements">,
  patch: (el: ElementView) => ElementView,
): ElementView | undefined {
  let patched: ElementView | undefined;
  for (const query of queries) {
    for (const { args, value } of store.getAllQueries(query)) {
      const list = value as ElementView[] | undefined;
      if (!list) continue;
      let changed = false;
      const next = list.map((el) => {
        if (el._id !== id) return el;
        changed = true;
        patched = patch(el);
        return patched;
      });
      if (changed) store.setQuery(query, args, next as never);
    }
  }
  return patched;
}

function removeFromQueries(
  store: OptimisticLocalStore,
  queries: readonly ElementListQuery[],
  predicate: (el: ElementView) => boolean,
) {
  for (const query of queries) {
    for (const { args, value } of store.getAllQueries(query)) {
      const list = value as ElementView[] | undefined;
      if (!list) continue;
      const next = list.filter((el) => !predicate(el));
      if (next.length !== list.length) store.setQuery(query, args, next as never);
    }
  }
}

function withOptimisticDerived(el: ElementView, patch: Partial<ElementView>): ElementView {
  const merged = { ...el, ...patch };
  const status = deriveStatus(merged);
  return {
    ...merged,
    status,
    pending: isPending({ status, action: merged.action, payload: merged.payload }),
    searchText: searchableText(merged.payload),
    updatedAt: Date.now(),
  };
}

function syncTaskLists(store: OptimisticLocalStore, el: ElementView) {
  const pending = store.getQuery(api.elements.pending, {});
  if (pending) {
    const exists = pending.some((item) => item._id === el._id);
    if (el.pending && !exists) {
      store.setQuery(api.elements.pending, {}, [el, ...pending]);
    } else if (!el.pending && exists) {
      store.setQuery(
        api.elements.pending,
        {},
        pending.filter((item) => item._id !== el._id),
      );
    }
  }

  const tasks = store.getQuery(api.elements.tasks, {});
  if (tasks) {
    const shouldBeInTasks = el.status !== "archived" && isElementTask(el);
    const exists = tasks.some((item) => item._id === el._id);
    if (shouldBeInTasks && !exists) {
      store.setQuery(api.elements.tasks, {}, [el, ...tasks]);
    } else if (!shouldBeInTasks && exists) {
      store.setQuery(
        api.elements.tasks,
        {},
        tasks.filter((item) => item._id !== el._id),
      );
    }
  }
}

function touchNoteUpdatedAt(store: OptimisticLocalStore, noteId: Id<"notes">, now: number) {
  const note = store.getQuery(api.notes.get, { id: noteId });
  if (note) store.setQuery(api.notes.get, { id: noteId }, { ...note, updatedAt: now });
  const list = store.getQuery(api.notes.list, {});
  if (list) {
    const next = list
      .map((n) => (n._id === noteId ? { ...n, updatedAt: now } : n))
      .sort((a, b) => b.updatedAt - a.updatedAt);
    store.setQuery(api.notes.list, {}, next);
  }
}

// ---------- Mutaciones sobre elementos ----------

export const useCreateElement = () =>
  useMutation(api.elements.create).withOptimisticUpdate((store, { noteId, payload }) => {
    const now = Date.now();
    const typedPayload = payload as ElementPayload;
    const list = store.getQuery(api.elements.byNote, { noteId });
    const last = list?.[list.length - 1];
    const optimistic: ElementView = {
      _id: createId(OPTIMISTIC_PREFIX) as Id<"elements">,
      _creationTime: now,
      noteId,
      order: orderBetween(last?.order),
      status: "inbox",
      action: null,
      tagIds: [],
      payload: typedPayload,
      pending: isPending({ status: "inbox", action: null, payload: typedPayload }),
      searchText: searchableText(typedPayload),
      updatedAt: now,
      fileUrl: null,
      fileUrls: {},
    };
    if (list !== undefined) {
      store.setQuery(api.elements.byNote, { noteId }, [...list, optimistic]);
    }
    syncTaskLists(store, optimistic);
    touchNoteUpdatedAt(store, noteId, now);
  });

export const useUpdatePayload = () =>
  useMutation(api.elements.updatePayload).withOptimisticUpdate((store, { id, payload }) => {
    const updated = patchInQueries(store, ALL_ELEMENT_QUERIES, id, (el) =>
      withOptimisticDerived(el, { payload: payload as ElementPayload }),
    );
    if (updated) syncTaskLists(store, updated);
  });

export const useCompleteTask = () =>
  useMutation(api.elements.completeTask).withOptimisticUpdate((store, { id, done }) => {
    const updated = patchInQueries(store, ALL_ELEMENT_QUERIES, id, (el) =>
      el.action ? withOptimisticDerived(el, { action: { ...el.action, done } }) : el,
    );
    if (updated) syncTaskLists(store, updated);
  });

export const useToggleTask = () =>
  useMutation(api.elements.toggleTask).withOptimisticUpdate((store, { id }) => {
    const updated = patchInQueries(store, ALL_ELEMENT_QUERIES, id, (el) =>
      withOptimisticDerived(el, { action: el.action ? null : { done: false, dueAt: null } }),
    );
    if (updated) syncTaskLists(store, updated);
  });

export const useToggleTag = () =>
  useMutation(api.elements.toggleTag).withOptimisticUpdate((store, { id, tagId }) => {
    const updated = patchInQueries(store, ALL_ELEMENT_QUERIES, id, (el) =>
      withOptimisticDerived(el, { tagIds: toggleIn(el.tagIds, tagId) }),
    );
    const byTag = store.getQuery(api.elements.byTag, { tagId });
    if (byTag && updated) {
      const hasTag = updated.tagIds.includes(tagId);
      const exists = byTag.some((el) => el._id === id);
      if (hasTag && !exists) store.setQuery(api.elements.byTag, { tagId }, [...byTag, updated]);
      else if (!hasTag && exists)
        store.setQuery(
          api.elements.byTag,
          { tagId },
          byTag.filter((el) => el._id !== id),
        );
    }
  });

export const useAddTagByName = () =>
  useMutation(api.elements.addTagByName).withOptimisticUpdate((store, { id, name }) => {
    const clean = normalizeTagName(name);
    if (!clean) return;
    const lower = clean.toLowerCase();
    const tags = store.getQuery(api.tags.list, {});
    const existing = tags?.find((t) => t.name.toLowerCase() === lower);
    const tagId = existing?._id ?? (createId(`${OPTIMISTIC_PREFIX}tag`) as Id<"tags">);
    if (!existing && tags !== undefined) {
      const newTag: Doc<"tags"> = {
        _id: tagId,
        _creationTime: Date.now(),
        name: clean,
        color: pickColor(clean),
      };
      store.setQuery(
        api.tags.list,
        {},
        [...tags, newTag].sort((a, b) => a.name.localeCompare(b.name)),
      );
    }
    const current = findElementInStore(store, id);
    if (!current || current.tagIds.includes(tagId)) return;
    const updated = patchInQueries(store, ALL_ELEMENT_QUERIES, id, (el) =>
      withOptimisticDerived(el, { tagIds: [...el.tagIds, tagId] }),
    );
    const byTag = store.getQuery(api.elements.byTag, { tagId });
    if (byTag && updated && !byTag.some((el) => el._id === id)) {
      store.setQuery(api.elements.byTag, { tagId }, [...byTag, updated]);
    }
  });

export const useArchiveElement = () =>
  useMutation(api.elements.archive).withOptimisticUpdate((store, { id }) => {
    const current = findElementInStore(store, id);
    removeFromQueries(
      store,
      [
        api.elements.byNote as unknown as ElementListQuery,
        api.elements.pending as unknown as ElementListQuery,
        api.elements.tasks as unknown as ElementListQuery,
        api.elements.search as unknown as ElementListQuery,
      ],
      (el) => el._id === id,
    );
    patchInQueries(store, [api.elements.byTag as unknown as ElementListQuery], id, (el) =>
      withOptimisticDerived(el, { status: "archived" }),
    );
    const archivedList = store.getQuery(api.elements.archived, {});
    if (archivedList && current && !archivedList.some((el) => el._id === id)) {
      store.setQuery(api.elements.archived, {}, [
        withOptimisticDerived(current, { status: "archived" }),
        ...archivedList,
      ]);
    }
  });

export const useUnarchiveElement = () =>
  useMutation(api.elements.unarchive).withOptimisticUpdate((store, { id }) => {
    const current = findElementInStore(store, id);
    removeFromQueries(
      store,
      [api.elements.archived as unknown as ElementListQuery],
      (el) => el._id === id,
    );
    if (!current) return;
    const restored = withOptimisticDerived(current, {
      status: current.tagIds.length > 0 ? "organized" : "inbox",
    });
    patchInQueries(store, [api.elements.byTag as unknown as ElementListQuery], id, () => restored);
    const byNote = store.getQuery(api.elements.byNote, { noteId: current.noteId });
    if (byNote && !byNote.some((el) => el._id === id)) {
      const next = [...byNote, restored].sort((a, b) => a.order - b.order);
      store.setQuery(api.elements.byNote, { noteId: current.noteId }, next);
    }
    syncTaskLists(store, restored);
  });

export const useReorderElement = () =>
  useMutation(api.elements.reorder).withOptimisticUpdate((store, { id, beforeId, afterId }) => {
    for (const { args, value } of store.getAllQueries(api.elements.byNote)) {
      if (!value) continue;
      const current = value.find((el) => el._id === id);
      if (!current) continue;

      const without = value.filter((el) => el._id !== id);
      const beforeIdx = beforeId ? without.findIndex((el) => el._id === beforeId) : -1;
      const afterIdx = afterId ? without.findIndex((el) => el._id === afterId) : -1;
      const beforeEl = beforeIdx !== -1 ? without[beforeIdx] : undefined;
      const afterEl = afterIdx !== -1 ? without[afterIdx] : undefined;

      let insertAt = without.length;
      if (afterIdx !== -1) insertAt = afterIdx;
      else if (beforeIdx !== -1) insertAt = beforeIdx + 1;

      const nextOrder = orderBetween(beforeEl?.order, afterEl?.order);
      const needsRebalance =
        beforeEl !== undefined &&
        afterEl !== undefined &&
        (nextOrder === beforeEl.order ||
          nextOrder === afterEl.order ||
          afterEl.order - beforeEl.order < 1e-6);

      const reordered = [
        ...without.slice(0, insertAt),
        { ...current, order: nextOrder },
        ...without.slice(insertAt),
      ];

      const nextList = needsRebalance
        ? reordered.map((item, index) => ({ ...item, order: index + 1 }))
        : reordered;

      store.setQuery(api.elements.byNote, args, nextList);
      break;
    }
  });

export const useRemoveElement = () =>
  useMutation(api.elements.remove).withOptimisticUpdate((store, { id }) => {
    const now = Date.now();
    const current = findElementInStore(store, id);
    removeFromQueries(store, ALL_ELEMENT_QUERIES, (el) => el._id === id);
    if (current) {
      const trashed = store.getQuery(api.elements.trashed, {});
      if (trashed && !trashed.some((el) => el._id === id)) {
        store.setQuery(api.elements.trashed, {}, [
          withOptimisticDerived(current, { deletedAt: now }),
          ...trashed,
        ]);
      }
      touchNoteUpdatedAt(store, current.noteId, now);
    }
  });

export const useRestoreElement = () =>
  useMutation(api.elements.restore).withOptimisticUpdate((store, { id }) => {
    const trashed = store.getQuery(api.elements.trashed, {});
    const current = trashed?.find((el) => el._id === id);
    if (trashed) {
      store.setQuery(
        api.elements.trashed,
        {},
        trashed.filter((el) => el._id !== id),
      );
    }
    if (!current) return;
    const restored = withOptimisticDerived(current, { deletedAt: undefined });
    const byNote = store.getQuery(api.elements.byNote, { noteId: current.noteId });
    if (byNote && restored.status !== "archived" && !byNote.some((el) => el._id === id)) {
      store.setQuery(
        api.elements.byNote,
        { noteId: current.noteId },
        [...byNote, restored].sort((a, b) => a.order - b.order),
      );
    }
    syncTaskLists(store, restored);
  });

export const usePermanentRemoveElement = () =>
  useMutation(api.elements.permanentRemove).withOptimisticUpdate((store, { id }) => {
    const trashed = store.getQuery(api.elements.trashed, {});
    if (trashed) {
      store.setQuery(
        api.elements.trashed,
        {},
        trashed.filter((el) => el._id !== id),
      );
    }
    removeFromQueries(store, ALL_ELEMENT_QUERIES, (el) => el._id === id);
  });

// ---------- Mutaciones sobre notas ----------

export const useCreateNote = () =>
  useMutation(api.notes.create).withOptimisticUpdate((store, { title = "" }) => {
    const now = Date.now();
    const list = store.getQuery(api.notes.list, {});
    if (list === undefined) return;
    const optimistic: Doc<"notes"> = {
      _id: createId(`${OPTIMISTIC_PREFIX}note`) as Id<"notes">,
      _creationTime: now,
      title,
      pinned: false,
      archived: false,
      done: false,
      updatedAt: now,
    };
    store.setQuery(api.notes.list, {}, [optimistic, ...list]);
  });

export const useRenameNote = () =>
  useMutation(api.notes.rename).withOptimisticUpdate((store, { id, title }) => {
    const now = Date.now();
    const note = store.getQuery(api.notes.get, { id });
    if (note) store.setQuery(api.notes.get, { id }, { ...note, title, updatedAt: now });
    const list = store.getQuery(api.notes.list, {});
    if (list)
      store.setQuery(
        api.notes.list,
        {},
        list
          .map((n) => (n._id === id ? { ...n, title, updatedAt: now } : n))
          .sort((a, b) => b.updatedAt - a.updatedAt),
      );
    const archivedList = store.getQuery(api.notes.archived, {});
    if (archivedList)
      store.setQuery(
        api.notes.archived,
        {},
        archivedList
          .map((n) => (n._id === id ? { ...n, title, updatedAt: now } : n))
          .sort((a, b) => b.updatedAt - a.updatedAt),
      );
  });

export const useSetNoteDone = () =>
  useMutation(api.notes.setDone).withOptimisticUpdate((store, { id, done }) => {
    const now = Date.now();
    const note = store.getQuery(api.notes.get, { id });
    if (note) store.setQuery(api.notes.get, { id }, { ...note, done, updatedAt: now });
    const list = store.getQuery(api.notes.list, {});
    if (list) {
      store.setQuery(
        api.notes.list,
        {},
        list.map((n) => (n._id === id ? { ...n, done, updatedAt: now } : n)),
      );
    }
    const archivedList = store.getQuery(api.notes.archived, {});
    if (archivedList) {
      store.setQuery(
        api.notes.archived,
        {},
        archivedList.map((n) => (n._id === id ? { ...n, done, updatedAt: now } : n)),
      );
    }
  });

export const useSetNoteArchived = () =>
  useMutation(api.notes.setArchived).withOptimisticUpdate((store, { id, archived }) => {
    const now = Date.now();
    const note = store.getQuery(api.notes.get, { id });
    const list = store.getQuery(api.notes.list, {});
    const archivedList = store.getQuery(api.notes.archived, {});
    const current =
      note ?? list?.find((n) => n._id === id) ?? archivedList?.find((n) => n._id === id);

    if (note) store.setQuery(api.notes.get, { id }, { ...note, archived, updatedAt: now });
    if (!current) return;
    const updated = { ...current, archived, updatedAt: now };

    if (list) {
      const next = archived
        ? list.filter((n) => n._id !== id)
        : [updated, ...list.filter((n) => n._id !== id)].sort((a, b) => b.updatedAt - a.updatedAt);
      store.setQuery(api.notes.list, {}, next);
    }
    if (archivedList) {
      const next = archived
        ? [updated, ...archivedList.filter((n) => n._id !== id)].sort(
            (a, b) => b.updatedAt - a.updatedAt,
          )
        : archivedList.filter((n) => n._id !== id);
      store.setQuery(api.notes.archived, {}, next);
    }
  });

export const useRemoveNote = () =>
  useMutation(api.notes.remove).withOptimisticUpdate((store, { id }) => {
    const now = Date.now();
    const note = store.getQuery(api.notes.get, { id });
    const list = store.getQuery(api.notes.list, {});
    const archivedList = store.getQuery(api.notes.archived, {});
    const current =
      note ?? list?.find((n) => n._id === id) ?? archivedList?.find((n) => n._id === id);

    if (note) store.setQuery(api.notes.get, { id }, { ...note, deletedAt: now, updatedAt: now });
    if (list) {
      store.setQuery(
        api.notes.list,
        {},
        list.filter((n) => n._id !== id),
      );
    }
    if (archivedList) {
      store.setQuery(
        api.notes.archived,
        {},
        archivedList.filter((n) => n._id !== id),
      );
    }
    const trashedList = store.getQuery(api.notes.trashed, {});
    if (trashedList && current && !trashedList.some((n) => n._id === id)) {
      store.setQuery(api.notes.trashed, {}, [
        { ...current, deletedAt: now, updatedAt: now },
        ...trashedList,
      ]);
    }
    removeFromQueries(store, ALL_ELEMENT_QUERIES, (el) => el.noteId === id);
  });

export const useRestoreNote = () =>
  useMutation(api.notes.restore).withOptimisticUpdate((store, { id }) => {
    const now = Date.now();
    const note = store.getQuery(api.notes.get, { id });
    const trashedList = store.getQuery(api.notes.trashed, {});
    const current = note ?? trashedList?.find((n) => n._id === id);

    if (trashedList) {
      store.setQuery(
        api.notes.trashed,
        {},
        trashedList.filter((n) => n._id !== id),
      );
    }
    if (!current) return;
    const restored: Doc<"notes"> = { ...current, updatedAt: now };
    delete restored.deletedAt;

    if (note) store.setQuery(api.notes.get, { id }, restored);
    if (restored.archived) {
      const archivedList = store.getQuery(api.notes.archived, {});
      if (archivedList && !archivedList.some((n) => n._id === id)) {
        store.setQuery(
          api.notes.archived,
          {},
          [restored, ...archivedList].sort((a, b) => b.updatedAt - a.updatedAt),
        );
      }
    } else {
      const list = store.getQuery(api.notes.list, {});
      if (list && !list.some((n) => n._id === id)) {
        store.setQuery(
          api.notes.list,
          {},
          [restored, ...list].sort((a, b) => b.updatedAt - a.updatedAt),
        );
      }
    }
  });

export const usePermanentRemoveNote = () =>
  useMutation(api.notes.permanentRemove).withOptimisticUpdate((store, { id }) => {
    const note = store.getQuery(api.notes.get, { id });
    if (note !== undefined) store.setQuery(api.notes.get, { id }, null);
    const trashedList = store.getQuery(api.notes.trashed, {});
    if (trashedList) {
      store.setQuery(
        api.notes.trashed,
        {},
        trashedList.filter((n) => n._id !== id),
      );
    }
    const trashedElements = store.getQuery(api.elements.trashed, {});
    if (trashedElements) {
      store.setQuery(
        api.elements.trashed,
        {},
        trashedElements.filter((el) => el.noteId !== id),
      );
    }
    const byNote = store.getQuery(api.elements.byNote, { noteId: id });
    if (byNote !== undefined) store.setQuery(api.elements.byNote, { noteId: id }, []);
    removeFromQueries(store, ALL_ELEMENT_QUERIES, (el) => el.noteId === id);
  });

export const useEmptyTrash = () =>
  useMutation(api.trash.empty).withOptimisticUpdate((store) => {
    const trashedNotes = store.getQuery(api.notes.trashed, {});
    if (trashedNotes !== undefined) store.setQuery(api.notes.trashed, {}, []);
    const trashedElements = store.getQuery(api.elements.trashed, {});
    if (trashedElements !== undefined) store.setQuery(api.elements.trashed, {}, []);
  });

// ---------- Mutaciones sobre etiquetas ----------

export const useCreateTag = () =>
  useMutation(api.tags.create).withOptimisticUpdate((store, { name, color }) => {
    const clean = normalizeTagName(name);
    if (!clean) return;
    const lower = clean.toLowerCase();
    const tags = store.getQuery(api.tags.list, {});
    if (!tags || tags.some((t) => t.name.toLowerCase() === lower)) return;
    const optimistic: Doc<"tags"> = {
      _id: createId(`${OPTIMISTIC_PREFIX}tag`) as Id<"tags">,
      _creationTime: Date.now(),
      name: clean,
      color: color?.trim() || pickColor(clean),
    };
    store.setQuery(
      api.tags.list,
      {},
      [...tags, optimistic].sort((a, b) => a.name.localeCompare(b.name)),
    );
  });

export const useUpdateTag = () =>
  useMutation(api.tags.update).withOptimisticUpdate((store, { id, name, color }) => {
    const clean = normalizeTagName(name);
    if (!clean) return;
    const lower = clean.toLowerCase();
    const tags = store.getQuery(api.tags.list, {});
    if (!tags) return;
    if (tags.some((t) => t.name.toLowerCase() === lower && t._id !== id)) return;
    store.setQuery(
      api.tags.list,
      {},
      tags
        .map((t) => (t._id === id ? { ...t, name: clean, color: color.trim() || t.color } : t))
        .sort((a, b) => a.name.localeCompare(b.name)),
    );
  });

export const useRemoveTag = () =>
  useMutation(api.tags.remove).withOptimisticUpdate((store, { id }) => {
    const tags = store.getQuery(api.tags.list, {});
    if (tags) {
      store.setQuery(
        api.tags.list,
        {},
        tags.filter((t) => t._id !== id),
      );
    }
    for (const query of ALL_ELEMENT_QUERIES) {
      for (const { args, value } of store.getAllQueries(query)) {
        const list = value as ElementView[] | undefined;
        if (!list) continue;
        let changed = false;
        const next = list.map((el) => {
          if (!el.tagIds.includes(id)) return el;
          changed = true;
          return withOptimisticDerived(el, { tagIds: el.tagIds.filter((x) => x !== id) });
        });
        if (changed) store.setQuery(query, args, next as never);
      }
    }
    const byTag = store.getQuery(api.elements.byTag, { tagId: id });
    if (byTag !== undefined) store.setQuery(api.elements.byTag, { tagId: id }, []);
  });
