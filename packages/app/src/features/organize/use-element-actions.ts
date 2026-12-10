import type { ElementView } from "@fm-notes/backend";
import type { ElementPayload } from "@fm-notes/core";
import {
  isOptimisticId,
  useAddTagByName,
  useArchiveElement,
  useCompleteTask,
  useRemoveElement,
  useToggleTag,
  useToggleTask,
  useUnarchiveElement,
  useUpdatePayload,
} from "../../data/mutations";

/** Casos de uso sobre un elemento; cada uno es una mutación optimista de Convex. */
export function useElementActions(el: ElementView) {
  const updatePayload = useUpdatePayload();
  const completeTask = useCompleteTask();
  const toggleTag = useToggleTag();
  const addTagByName = useAddTagByName();
  const toggleTask = useToggleTask();
  const archive = useArchiveElement();
  const unarchive = useUnarchiveElement();
  const remove = useRemoveElement();
  const id = el._id;
  const pendingCreate = isOptimisticId(id);

  return {
    updatePayload: (payload: ElementPayload) =>
      pendingCreate ? undefined : updatePayload({ id, payload }),
    toggleTag: (tagId: ElementView["tagIds"][number]) =>
      pendingCreate || isOptimisticId(tagId) ? undefined : toggleTag({ id, tagId }),
    addTagByName: (name: string) => (pendingCreate ? undefined : addTagByName({ id, name })),
    toggleTask: () => (pendingCreate ? undefined : toggleTask({ id })),
    completeTask: (done: boolean) => (pendingCreate ? undefined : completeTask({ id, done })),
    archive: () => (pendingCreate ? undefined : archive({ id })),
    unarchive: () => (pendingCreate ? undefined : unarchive({ id })),
    remove: () => (pendingCreate ? undefined : remove({ id })),
  };
}
