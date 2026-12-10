import { api, type Id } from "@fm-notes/backend";
import { useQuery } from "convex/react";
import { useParams } from "react-router";
import { useMainScrollRef, useRememberScroll } from "../../data/scroll-memory";
import { ElementList } from "../organize/element-list";

export function TagPage() {
  const tagId = useParams().tagId as Id<"tags">;
  const mainScrollRef = useMainScrollRef();
  const tags = useQuery(api.tags.list);
  const elements = useQuery(api.elements.byTag, { tagId });
  const tag = tags?.find((t) => t._id === tagId);
  useRememberScroll(
    mainScrollRef,
    `route:/tags/${tagId}`,
    tags !== undefined && (!tag || elements !== undefined),
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
      <h1 className="text-2xl font-semibold" style={{ color: tag?.color }}>
        {tag ? `#${tag.name}` : "Etiqueta"}
      </h1>
      <ElementList
        elements={tags && (tag ? elements : [])}
        empty={tag ? "Nada con esta etiqueta todavía." : "Esta etiqueta ya no existe."}
      />
    </div>
  );
}
