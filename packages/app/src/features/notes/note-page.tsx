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
  return <NoteWorkspace key={noteId} noteId={noteId} />;
}

function NoteWorkspace({ noteId }: { noteId: Id<"notes"> }) {
  const navigate = useNavigate();
  const note = useQuery(api.notes.get, { id: noteId });
  const notes = useQuery(api.notes.list) ?? [];
  const elements = useQuery(api.elements.byNote, { noteId });
  const rename = useRenameNote();
  const removeNote = useRemoveNote();

  const [confirmDeleteId, setConfirmDeleteId] = useState<Id<"notes"> | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const shouldScrollRef = useRef(false);

  const elementCount = elements?.length ?? 0;
  useEffect(() => {
    if (!shouldScrollRef.current || elementCount === 0) return;
    shouldScrollRef.current = false;
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [elementCount]);

  const title = note?.title ?? notes.find((item) => item._id === noteId)?.title ?? "";
  const confirmDelete = confirmDeleteId === noteId;

  const handleDelete = () => {
    setConfirmDeleteId(null);
    const next = notes.find((n) => n._id !== noteId && !isOptimisticId(n._id));
    navigate(next ? `/notes/${next._id}` : "/");
    void removeNote({ id: noteId });
  };

  return (
    <div className="flex h-full flex-col">
      <header className="shrink-0 border-b border-border/60 bg-surface px-4 py-3 md:px-10">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-3">
          <input
            aria-label="Título de la nota"
            disabled={!note}
            value={title}
            onChange={(e) => rename({ id: noteId, title: e.target.value })}
            placeholder={note === undefined && !title ? "Cargando…" : "Sin título"}
            className="h-8 min-w-0 flex-1 bg-transparent text-2xl font-semibold outline-none"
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
              disabled={!note}
              className="-mr-2 shrink-0 p-2 text-ink-muted hover:text-red-500"
              onClick={() => setConfirmDeleteId(noteId)}
            >
              <Trash2 className="size-4" />
            </Button>
          )}
        </div>
      </header>

      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto px-4 py-4 [scrollbar-gutter:stable_both-edges] md:px-10"
      >
        <div className="mx-auto w-full max-w-3xl">
          {note === null ? (
            <p className="py-12 text-center text-sm text-ink-muted">Esta nota ya no existe.</p>
          ) : (
            <ElementList
              elements={note ? elements : undefined}
              variant="note"
              reorderable
              empty="Inbox vacío. Escribe abajo para añadir tu primer elemento."
            />
          )}
        </div>
      </div>

      <div
        inert={!note || elements === undefined}
        hidden={note === null}
        className="shrink-0 border-t border-border/60 bg-surface px-4 py-2.5 md:px-10"
      >
        <div className="mx-auto w-full max-w-3xl">
          <CaptureBar
            noteId={noteId}
            onCaptured={() => {
              shouldScrollRef.current = true;
            }}
          />
        </div>
      </div>
    </div>
  );
}
