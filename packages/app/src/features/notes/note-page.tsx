import { api, type Id } from "@fm-notes/backend";
import { getNoteState, TRASH_RETENTION_DAYS } from "@fm-notes/core";
import { Button, cn } from "@fm-notes/ui";
import { useQuery } from "convex/react";
import { Archive, ArchiveRestore, Circle, CircleCheck, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { ConfirmDialog } from "../../components/confirm-dialog";
import {
  isOptimisticId,
  useRemoveNote,
  useRenameNote,
  useRestoreNote,
  useSetNoteArchived,
  useSetNoteDone,
} from "../../data/mutations";
import { saveScroll, useRememberScroll } from "../../data/scroll-memory";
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
  const setNoteDone = useSetNoteDone();
  const setNoteArchived = useSetNoteArchived();
  const removeNote = useRemoveNote();
  const restoreNote = useRestoreNote();

  const [confirmTrashOpen, setConfirmTrashOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const shouldScrollRef = useRef(false);

  const isScrollReady = note !== undefined && elements !== undefined;
  useRememberScroll(scrollRef, `note:${noteId}`, isScrollReady);

  const elementCount = elements?.length ?? 0;
  useEffect(() => {
    if (!shouldScrollRef.current || elementCount === 0) return;
    shouldScrollRef.current = false;
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    saveScroll(`note:${noteId}`, el.scrollHeight);
  }, [elementCount, noteId]);

  const title = note?.title ?? notes.find((item) => item._id === noteId)?.title ?? "";
  const optimistic = isOptimisticId(noteId);
  const noteState = note ? getNoteState(note) : "pending";
  const isTrashed = note?.deletedAt !== undefined;
  const isArchived = noteState === "archived";
  const isDone = noteState === "done";

  const handleToggleDone = () => {
    if (!note || optimistic || isArchived || isTrashed) return;
    void setNoteDone({ id: noteId, done: !isDone });
  };

  const handleToggleArchived = () => {
    if (!note || optimistic || isTrashed) return;
    void setNoteArchived({ id: noteId, archived: !isArchived });
  };

  const handleConfirmTrash = () => {
    setConfirmTrashOpen(false);
    const next = notes.find((n) => n._id !== noteId && !isOptimisticId(n._id));
    navigate(next ? `/notes/${next._id}` : "/");
    void removeNote({ id: noteId });
  };

  return (
    <div className="flex h-full flex-col">
      <header className="shrink-0 border-b border-border/60 bg-surface px-4 py-3 md:px-10">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-2 px-3">
          <input
            aria-label="Título de la nota"
            disabled={!note || isTrashed}
            value={title}
            onChange={(e) => rename({ id: noteId, title: e.target.value })}
            placeholder={note === undefined && !title ? "Cargando…" : "Sin título"}
            className="h-8 min-w-0 flex-1 bg-transparent text-2xl font-semibold outline-none"
          />

          {note && !optimistic && !isArchived && !isTrashed && (
            <button
              type="button"
              onClick={handleToggleDone}
              aria-label={isDone ? "Marcar nota como pendiente" : "Marcar nota como finalizada"}
              title={isDone ? "Marcar nota como pendiente" : "Marcar nota como finalizada"}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition",
                isDone
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 dark:text-emerald-400"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-600 hover:bg-amber-500/20 dark:text-amber-400",
              )}
            >
              {isDone ? (
                <CircleCheck className="size-3.5 shrink-0" />
              ) : (
                <Circle className="size-3.5 shrink-0" />
              )}
              <span className="hidden sm:inline">{isDone ? "Finalizada" : "Pendiente"}</span>
            </button>
          )}

          {note && !optimistic && !isTrashed && (
            <Button
              aria-label={isArchived ? "Desarchivar nota" : "Archivar nota"}
              title={isArchived ? "Desarchivar nota" : "Archivar nota"}
              className="shrink-0 p-2 text-ink-muted hover:text-ink"
              onClick={handleToggleArchived}
            >
              {isArchived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
            </Button>
          )}

          {!isTrashed && (
            <Button
              aria-label="Eliminar nota"
              title="Mover a la papelera"
              disabled={!note}
              className="-mr-2 shrink-0 p-2 text-ink-muted hover:text-red-500"
              onClick={() => setConfirmTrashOpen(true)}
            >
              <Trash2 className="size-4" />
            </Button>
          )}
        </div>
      </header>

      {isTrashed && (
        <div className="shrink-0 border-b border-border/60 bg-amber-500/10 px-4 py-2 md:px-10">
          <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-3 text-xs text-amber-700 dark:text-amber-300">
            <span className="inline-flex items-center gap-1.5">
              <Trash2 className="size-3.5 shrink-0" />
              Esta nota está en la papelera y se eliminará automáticamente tras{" "}
              {TRASH_RETENTION_DAYS} días.
            </span>
            <Button
              variant="outline"
              className="px-2.5 py-1 text-xs"
              onClick={() => void restoreNote({ id: noteId })}
            >
              <RotateCcw className="size-3.5" />
              Restaurar
            </Button>
          </div>
        </div>
      )}

      {!isTrashed && isArchived && (
        <div className="shrink-0 border-b border-border/60 bg-surface-muted/80 px-4 py-2 md:px-10">
          <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-3 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <Archive className="size-3.5 shrink-0" />
              Esta nota está archivada.
            </span>
            <Button
              variant="outline"
              className="px-2.5 py-1 text-xs"
              onClick={handleToggleArchived}
            >
              <ArchiveRestore className="size-3.5" />
              Desarchivar
            </Button>
          </div>
        </div>
      )}

      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto px-4 py-4 [overflow-anchor:none] [scrollbar-gutter:stable_both-edges] md:px-10"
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
        inert={!note || elements === undefined || isTrashed}
        hidden={note === null || isTrashed}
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

      <ConfirmDialog
        open={confirmTrashOpen}
        title="¿Mover nota a la papelera?"
        description={`La nota "${title || "Sin título"}" se moverá a la papelera y se eliminará automáticamente después de ${TRASH_RETENTION_DAYS} días.`}
        confirmLabel="Mover a la papelera"
        onConfirm={handleConfirmTrash}
        onCancel={() => setConfirmTrashOpen(false)}
      />
    </div>
  );
}
