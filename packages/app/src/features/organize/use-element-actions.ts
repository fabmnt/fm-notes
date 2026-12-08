import type { ElementView } from "@fm-notes/backend";
import type { ElementPayload } from "@fm-notes/core";
import {
  isOptimisticId,
  useAddTagByName,
  useAddToNewIdea,
  useArchiveElement,
  useCompleteTask,
  useRemoveElement,
  useToggleIdea,
  useToggleTag,
  useToggleTask,
  useUpdatePayload,
} from "../../data/mutations";

/** Casos de uso sobre un elemento; cada uno es una mutación optimista de Convex. */
export function useElementActions(el: ElementView) {
  const updatePayload = useUpdatePayload();
  const completeTask = useCompleteTask();
  const toggleTag = useToggleTag();
  const toggleIdea = useToggleIdea();
  const addTagByName = useAddTagByName();
  const addToNewIdea = useAddToNewIdea();
  const toggleTask = useToggleTask();
  const archive = useArchiveElement();
  const remove = useRemoveElement();
  const id = el._id;
  const pendingCreate = isOptimisticId(id);

  return {
    updatePayload: (payload: ElementPayload) =>
      pendingCreate ? undefined : updatePayload({ id, payload }),
    toggleTag: (tagId: ElementView["tagIds"][number]) =>
      pendingCreate || isOptimisticId(tagId) ? undefined : toggleTag({ id, tagId }),
    toggleIdea: (ideaId: ElementView["ideaIds"][number]) =>
      pendingCreate || isOptimisticId(ideaId) ? undefined : toggleIdea({ id, ideaId }),
    addTagByName: (name: string) => (pendingCreate ? undefined : addTagByName({ id, name })),
    addToNewIdea: (title: string) => (pendingCreate ? undefined : addToNewIdea({ id, title })),
    toggleTask: () => (pendingCreate ? undefined : toggleTask({ id })),
    completeTask: (done: boolean) => (pendingCreate ? undefined : completeTask({ id, done })),
    archive: () => (pendingCreate ? undefined : archive({ id })),
    remove: () => (pendingCreate ? undefined : remove({ id })),
  };
}
