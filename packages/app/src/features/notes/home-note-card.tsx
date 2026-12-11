import type { Doc, Id, NoteHomeMeta } from "@fm-notes/backend";
import { formatRelativeTime, getNoteState, TRASH_RETENTION_DAYS } from "@fm-notes/core";
import { Card, Chip, cn } from "@fm-notes/ui";
import { Archive, ArchiveRestore, Circle, CircleCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "../../components/confirm-dialog";
import {
  isOptimisticId,
  useRemoveNote,
  useSetNoteArchived,
  useSetNoteDone,
} from "../../data/mutations";

interface HomeNoteCardProps {
  note: Doc<"notes">;
  meta?: NoteHomeMeta;
  tags: readonly Doc<"tags">[];
  onOpenNote: (noteId: Id<"notes">) => void;
  onSelectTag: (tagId: Id<"tags">) => void;
}

/** Tarjeta de nota para el inicio con icono de estado, etiquetas heredadas y acciones rápidas. */
export function HomeNoteCard({ note, meta, tags, onOpenNote, onSelectTag }: HomeNoteCardProps) {
  const setNoteDone = useSetNoteDone();
  const setNoteArchived = useSetNoteArchived();
  const removeNote = useRemoveNote();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const optimistic = isOptimisticId(note._id);
  const state = getNoteState(note);
  const isArchived = state === "archived";
  const isDone = state === "done";
  const noteTags = meta ? tags.filter((t) => meta.tagIds.includes(t._id)) : [];

  const elementCount = meta?.elementCount ?? 0;
  const pendingCount = meta?.pendingCount ?? 0;

  return (
    <Card className="flex flex-col gap-3 p-4 transition hover:border-border/80">
      <div className="flex items-start gap-2.5">
        {!isArchived ? (
          <button
            type="button"
            disabled={optimistic}
            aria-label={
              isDone
                ? `Marcar nota ${note.title || "Sin título"} como pendiente`
                : `Marcar nota ${note.title || "Sin título"} como finalizada`
            }
            title={isDone ? "Marcar como pendiente" : "Marcar como finalizada"}
            onClick={() => void setNoteDone({ id: note._id, done: !isDone })}
            className={cn(
              "mt-0.5 shrink-0 transition disabled:opacity-50",
              isDone
                ? "text-emerald-500 hover:text-amber-500"
                : "text-amber-500 hover:text-emerald-500",
            )}
          >
            {isDone ? <CircleCheck className="size-4" /> : <Circle className="size-4" />}
          </button>
        ) : (
          <Archive className="mt-0.5 size-4 shrink-0 text-ink-muted" />
        )}

        <button
          type="button"
          onClick={() => onOpenNote(note._id)}
          className="min-w-0 flex-1 text-left"
        >
          <p
            className={cn(
              "truncate text-sm font-semibold text-ink hover:text-accent",
              isDone && "text-ink-muted line-through",
            )}
          >
            {note.title || "Sin título"}
          </p>
          <p className="mt-0.5 truncate text-xs text-ink-muted">
            {elementCount === 0
              ? "Sin elementos"
              : elementCount === 1
                ? "1 elemento"
                : `${elementCount} elementos`}
            {pendingCount > 0 &&
              ` · ${pendingCount === 1 ? "1 pendiente" : `${pendingCount} pendientes`}`}
          </p>
        </button>

        {!optimistic && (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              aria-label={isArchived ? "Desarchivar nota" : "Archivar nota"}
              title={isArchived ? "Desarchivar nota" : "Archivar nota"}
              onClick={() => void setNoteArchived({ id: note._id, archived: !isArchived })}
              className="rounded-md p-1.5 text-ink-muted transition hover:bg-surface-muted hover:text-ink"
            >
              {isArchived ? (
                <ArchiveRestore className="size-3.5" />
              ) : (
                <Archive className="size-3.5" />
              )}
            </button>
            <button
              type="button"
              aria-label={`Eliminar nota ${note.title || "Sin título"}`}
              title="Mover a la papelera"
              onClick={() => setConfirmDelete(true)}
              className="rounded-md p-1.5 text-ink-muted transition hover:bg-red-500/10 hover:text-red-500"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        )}
      </div>

      <footer className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2.5 text-xs text-ink-muted">
        {noteTags.map((tag) => (
          <button
            key={tag._id}
            type="button"
            onClick={() => onSelectTag(tag._id)}
            className="rounded-full transition hover:opacity-80"
            title={`Filtrar por #${tag.name}`}
          >
            <Chip color={tag.color}>#{tag.name}</Chip>
          </button>
        ))}

        <span className="ml-auto text-[11px] text-ink-muted">
          {formatRelativeTime(note.updatedAt)}
        </span>
      </footer>

      <ConfirmDialog
        open={confirmDelete}
        title="¿Mover nota a la papelera?"
        description={`La nota "${note.title || "Sin título"}" se moverá a la papelera y se eliminará automáticamente después de ${TRASH_RETENTION_DAYS} días.`}
        confirmLabel="Mover a la papelera"
        onConfirm={() => {
          setConfirmDelete(false);
          void removeNote({ id: note._id });
        }}
        onCancel={() => setConfirmDelete(false)}
      />
    </Card>
  );
}
