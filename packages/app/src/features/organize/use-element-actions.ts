import { api, type ElementView } from "@fm-notes/backend";
import type { ElementPayload } from "@fm-notes/core";
import { useMutation } from "convex/react";
import { useCompleteTask, useUpdatePayload } from "../../data/mutations";

/** Casos de uso sobre un elemento; cada uno es una mutación de Convex. */
export function useElementActions(el: ElementView) {
  const updatePayload = useUpdatePayload();
  const completeTask = useCompleteTask();
  const toggleTag = useMutation(api.elements.toggleTag);
  const toggleIdea = useMutation(api.elements.toggleIdea);
  const addTagByName = useMutation(api.elements.addTagByName);
  const addToNewIdea = useMutation(api.elements.addToNewIdea);
  const toggleTask = useMutation(api.elements.toggleTask);
  const archive = useMutation(api.elements.archive);
  const remove = useMutation(api.elements.remove);
  const id = el._id;

  return {
    updatePayload: (payload: ElementPayload) => updatePayload({ id, payload }),
    toggleTag: (tagId: ElementView["tagIds"][number]) => toggleTag({ id, tagId }),
    toggleIdea: (ideaId: ElementView["ideaIds"][number]) => toggleIdea({ id, ideaId }),
    addTagByName: (name: string) => addTagByName({ id, name }),
    addToNewIdea: (title: string) => addToNewIdea({ id, title }),
    toggleTask: () => toggleTask({ id }),
    completeTask: (done: boolean) => completeTask({ id, done }),
    archive: () => archive({ id }),
    remove: () => remove({ id }),
  };
}
