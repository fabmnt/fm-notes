import { api, type Id } from "@fm-notes/backend";
import { useQuery } from "convex/react";
import { useParams } from "react-router";
import { useUpdateIdea } from "../../data/mutations";
import { ElementList } from "../organize/element-list";

/** Una idea reúne elementos de cualquier nota. */
export function IdeaPage() {
  const ideaId = useParams().ideaId as Id<"ideas">;
  const idea = useQuery(api.ideas.get, { id: ideaId });
  const elements = useQuery(api.elements.byIdea, { ideaId });
  const update = useUpdateIdea();
  if (!idea) return null;
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
      <h1 className="flex items-center gap-2 text-2xl font-semibold">
        <span className="size-3 rounded-full" style={{ backgroundColor: idea.color }} />
        {idea.title}
      </h1>
      <textarea
        value={idea.summary}
        onChange={(e) => update({ id: idea._id, summary: e.target.value })}
        placeholder="Resume la idea en una o dos frases…"
        className="w-full resize-none bg-transparent text-sm text-ink-muted outline-none"
      />
      <ElementList
        elements={elements}
        empty="Asigna elementos a esta idea escribiendo !nombre en su tarjeta."
      />
    </div>
  );
}
