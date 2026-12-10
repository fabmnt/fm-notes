import { api } from "@fm-notes/backend";
import { useQuery } from "convex/react";
import { useMemo } from "react";
import { useNavigate } from "react-router";
import { ElementList } from "../organize/element-list";

/** Elementos archivados: pueden devolverse a su nota o eliminarse de forma definitiva. */
export function ArchivedPage() {
  const navigate = useNavigate();
  const elements = useQuery(api.elements.archived);
  const notes = useQuery(api.notes.list);
  const noteTitles = useMemo(() => new Map(notes?.map((n) => [n._id, n.title])), [notes]);

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">Archivados</h1>
        <p className="text-sm text-ink-muted">
          Desarchiva un elemento para devolverlo a su nota o elimínalo definitivamente.
        </p>
      </div>
      <ElementList
        elements={notes && elements}
        empty="No hay elementos archivados."
        noteTitles={noteTitles}
        onOpenNote={(noteId) => navigate(`/notes/${noteId}`)}
      />
    </div>
  );
}
