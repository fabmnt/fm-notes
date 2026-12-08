import { api, type Id } from "@fm-notes/backend";
import { Button } from "@fm-notes/ui";
import { useQuery } from "convex/react";
import { Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { isOptimisticId, useRemoveNote, useRenameNote } from "../../data/mutations";
import { CaptureBar } from "../capture/capture-bar";
import { ElementList } from "../organize/element-list";

/** Vista de nota estilo chat: título fijo arriba, elementos limpios en el centro, prompt abajo. */
export function NotePage() {
  const noteId = useParams().noteId as Id<"notes">;
  const navigate = useNavigate();
  const note = useQuery(api.notes.get, { id: noteId });
  const notes = useQuery(api.notes.list) ?? [];
  const elements = useQuery(api.elements.byNote, { noteId });
  const rename = useRenameNote();
  const removeNote = useRemoveNote();

  const [confirmDeleteId, setConfirmDeleteId] = useState<Id<"notes"> | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const shouldScrollRef = useRef(false);

  const elementCount = elements?.length ?? 0;
  useEffect(() => {
    if (!shouldScrollRef.current || elementCount === 0) return;
    shouldScrollRef.current = false;
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [elementCount]);

  if (note === undefined) return null;
  if (note === null) return <p className="p-6 text-ink-muted">Esta nota ya no existe.</p>;

  const confirmDelete = confirmDeleteId === note._id;

  const handleDelete = () => {
    setConfirmDeleteId(null);
    const next = notes.find((n) => n._id !== note._id && !isOptimisticId(n._id));
    navigate(next ? `/notes/${next._id}` : "/");
    void removeNote({ id: note._id });
  };

  return (
    <div className="flex h-full flex-col">
      {/* Cabecera fija con el título y la acción para eliminar la nota */}
      <header className="shrink-0 border-b border-border/60 bg-surface/95 px-4 py-3 backdrop-blur-xs md:px-6">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-3">
          <input
            value={note.title}
            onChange={(e) => rename({ id: note._id, title: e.target.value })}
            placeholder="Sin título"
            className="min-w-0 flex-1 bg-transparent text-2xl font-semibold outline-none"
          />
          {confirmDelete ? (
            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                className="bg-red-500 px-2.5 py-1 text-xs text-white hover:bg-red-600"
                onClick={handleDelete}
              >
                Eliminar
              </Button>
              <Button
                variant="outline"
                className="px-2.5 py-1 text-xs"
                onClick={() => setConfirmDeleteId(null)}
              >
                Cancelar
              </Button>
            </div>
          ) : (
            <Button
              aria-label="Eliminar nota"
              title="Eliminar nota"
              className="shrink-0 p-2 text-ink-muted hover:text-red-500"
              onClick={() => setConfirmDeleteId(note._id)}
            >
              <Trash2 className="size-4" />
            </Button>
          )}
        </div>
      </header>

      {/* Flujo de elementos: las tarjetas ocupan todo el ancho disponible al hacer hover */}
      <div className="flex-1 overflow-y-auto px-2 py-4 md:px-4">
        <ElementList
          elements={elements}
          variant="note"
          reorderable
          empty="Inbox vacío. Escribe abajo para añadir tu primer elemento."
        />
        <div ref={endRef} />
      </div>

      {/* Prompt inferior estilo chat */}
      <div className="shrink-0 border-t border-border/60 bg-surface/95 px-4 pb-4 pt-3 backdrop-blur-xs md:px-6">
        <div className="mx-auto w-full max-w-3xl">
          <CaptureBar
            noteId={note._id}
            onCaptured={() => {
              shouldScrollRef.current = true;
            }}
          />
        </div>
      </div>
    </div>
  );
}
