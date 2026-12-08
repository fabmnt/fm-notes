import { api } from "@fm-notes/backend";
import { useQuery } from "convex/react";
import { ElementList } from "../organize/element-list";

/** Todo lo pendiente: to-dos abiertos y cualquier elemento marcado como tarea. */
export function TasksPage() {
  const elements = useQuery(api.elements.pending);
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
      <h1 className="text-2xl font-semibold">Pendientes</h1>
      <ElementList elements={elements} empty="Sin tareas pendientes." />
    </div>
  );
}
