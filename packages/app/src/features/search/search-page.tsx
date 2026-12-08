import { api } from "@fm-notes/backend";
import { Input } from "@fm-notes/ui";
import { useQuery } from "convex/react";
import { useSearchParams } from "react-router";
import { ElementList } from "../organize/element-list";

/** Búsqueda de texto completo en todas las notas (índice de búsqueda de Convex). */
export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const elements = useQuery(api.elements.search, { q });
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
      <Input
        autoFocus
        value={q}
        onChange={(e) => setParams({ q: e.target.value }, { replace: true })}
        placeholder="Buscar en textos, enlaces, tablas y tareas…"
      />
      {q.trim() && <ElementList elements={elements} empty="Sin resultados." />}
    </div>
  );
}
