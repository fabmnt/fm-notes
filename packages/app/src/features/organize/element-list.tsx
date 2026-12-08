import { api, type ElementView } from "@fm-notes/backend";
import { useQuery } from "convex/react";
import { ElementCard } from "./element-card";

/** Lista reutilizable por nota, idea, etiqueta, búsqueda o pendientes. */
export function ElementList({
  elements,
  empty,
  variant = "card",
}: {
  elements: ElementView[] | undefined;
  empty: string;
  variant?: "card" | "note";
}) {
  const tags = useQuery(api.tags.list) ?? [];
  const ideas = useQuery(api.ideas.list) ?? [];

  if (!elements) return <p className="py-12 text-center text-sm text-ink-muted">Cargando…</p>;
  if (elements.length === 0)
    return <p className="py-12 text-center text-sm text-ink-muted">{empty}</p>;
  return (
    <div className={variant === "note" ? "space-y-1" : "space-y-3"}>
      {elements.map((el) => (
        <ElementCard key={el._id} element={el} tags={tags} ideas={ideas} variant={variant} />
      ))}
    </div>
  );
}
