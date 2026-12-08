import { api, type Id } from "@fm-notes/backend";
import { useQuery } from "convex/react";
import { useParams } from "react-router";
import { ElementList } from "../organize/element-list";

export function TagPage() {
  const tagId = useParams().tagId as Id<"tags">;
  const tags = useQuery(api.tags.list);
  const elements = useQuery(api.elements.byTag, { tagId });
  const tag = tags?.find((t) => t._id === tagId);
  if (!tag) return null;
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
      <h1 className="text-2xl font-semibold" style={{ color: tag.color }}>
        #{tag.name}
      </h1>
      <ElementList elements={elements} empty="Nada con esta etiqueta todavía." />
    </div>
  );
}
