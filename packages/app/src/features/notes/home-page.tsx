import { api, type Doc, type ElementView, type Id } from "@fm-notes/backend";
import { createId } from "@fm-notes/core";
import { getElementDefinition } from "@fm-notes/elements";
import { Button, Card, Chip, Dialog, Input } from "@fm-notes/ui";
import { useQuery } from "convex/react";
import { CheckCircle2, Circle, Clock, FileText, ListTodo, Plus, X } from "lucide-react";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import {
  isOptimisticId,
  useCompleteTask,
  useCreateElement,
  useCreateNote,
  useUpdatePayload,
} from "../../data/mutations";

const NEW_NOTE_VALUE = "__new_note__";
const MAX_VISIBLE_TODO_ITEMS = 4;

function formatUpdatedAt(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return "hace un momento";
  if (diffMin < 60) return `hace ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `hace ${diffDays} d`;
  return new Intl.DateTimeFormat("es", { day: "numeric", month: "short" }).format(
    new Date(timestamp),
  );
}

function summarizeElement(element: ElementView): string {
  const { payload } = element;
  switch (payload.kind) {
    case "text":
      return payload.plain.trim() || "Texto sin contenido";
    case "link":
      return payload.title?.trim() || payload.url;
    case "media":
      return payload.caption.trim() || payload.fileName;
    case "table":
      return `Tabla (${payload.rows.length}×${payload.columns.length})`;
    case "drawing":
      return "Dibujo";
    case "audio":
      return payload.transcript?.trim() || "Nota de voz";
    case "todo":
      return payload.items.find((item) => !item.done)?.text || "Lista de tareas";
  }
}

export function HomePage() {
  const navigate = useNavigate();
  const elements = useQuery(api.elements.pending);
  const notes = useQuery(api.notes.list);
  const tags = useQuery(api.tags.list) ?? [];
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const noteTitles = useMemo(() => {
    const map = new Map<Id<"notes">, string>();
    for (const note of notes ?? []) {
      map.set(note._id, note.title || "Sin título");
    }
    return map;
  }, [notes]);

  const availableNotes = useMemo(
    () => (notes ?? []).filter((n) => !isOptimisticId(n._id)),
    [notes],
  );

  const pendingCount = elements?.length ?? 0;
  const subtitle =
    elements === undefined
      ? "Cargando tus tareas…"
      : pendingCount === 0
        ? "Todo al día. No tienes tareas pendientes."
        : pendingCount === 1
          ? "1 tarea pendiente"
          : `${pendingCount} tareas pendientes`;

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-ink">Inicio</h1>
          <p className="text-sm text-ink-muted">{subtitle}</p>
        </div>
        <Button variant="primary" onClick={() => setIsCreateOpen(true)}>
          <Plus className="size-4" />
          Nueva tarea
        </Button>
      </header>

      {elements === undefined ? (
        <p role="status" className="py-12 text-center text-sm text-ink-muted">
          Cargando tareas…
        </p>
      ) : elements.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-12 text-center">
          <CheckCircle2 className="size-10 text-ink-muted" />
          <div className="space-y-1">
            <p className="font-medium text-ink">No tienes tareas pendientes</p>
            <p className="text-sm text-ink-muted">
              Crea una nueva tarea para empezar a organizar tu día.
            </p>
          </div>
          <Button variant="primary" onClick={() => setIsCreateOpen(true)}>
            <Plus className="size-4" />
            Nueva tarea
          </Button>
        </Card>
      ) : (
        <ul className="space-y-3" aria-label="Lista de tareas pendientes">
          {elements.map((element) => (
            <li key={element._id}>
              <TaskListItem
                element={element}
                tags={tags}
                noteTitle={noteTitles.get(element.noteId)}
                onOpenNote={(noteId) => navigate(`/notes/${noteId}`)}
              />
            </li>
          ))}
        </ul>
      )}

      <CreateTaskDialog
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        notes={availableNotes}
      />
    </div>
  );
}

interface TaskListItemProps {
  element: ElementView;
  tags: Doc<"tags">[];
  noteTitle?: string;
  onOpenNote: (noteId: Id<"notes">) => void;
}

function TaskListItem({ element, tags, noteTitle, onOpenNote }: TaskListItemProps) {
  const updatePayload = useUpdatePayload();
  const completeTask = useCompleteTask();
  const def = getElementDefinition(element.payload.kind);
  const elTags = tags.filter((t) => element.tagIds.includes(t._id));
  const optimistic = isOptimisticId(element._id);

  if (element.payload.kind === "todo") {
    const items = element.payload.items;
    const totalCount = items.length;
    const doneCount = items.filter((item) => item.done).length;
    const pendingItems = items.filter((item) => !item.done);
    const visibleItems = pendingItems.slice(0, MAX_VISIBLE_TODO_ITEMS);
    const remainingCount = pendingItems.length - visibleItems.length;

    const toggleTodoItem = (itemId: string) => {
      if (optimistic) return;
      const nextItems = items.map((item) =>
        item.id === itemId ? { ...item, done: !item.done } : item,
      );
      void updatePayload({ id: element._id, payload: { kind: "todo", items: nextItems } });
    };

    return (
      <Card className="space-y-3 p-4">
        <div className="space-y-2">
          {visibleItems.map((item) => (
            <label
              key={item.id}
              className="flex cursor-pointer items-start gap-2.5 text-sm text-ink"
            >
              <input
                type="checkbox"
                checked={item.done}
                disabled={optimistic}
                onChange={() => toggleTodoItem(item.id)}
                className="mt-0.5 size-4 shrink-0 rounded border-border accent-accent"
              />
              <span className="min-w-0 flex-1 break-words">{item.text}</span>
            </label>
          ))}
          {remainingCount > 0 && (
            <button
              type="button"
              onClick={() => onOpenNote(element.noteId)}
              className="text-xs font-medium text-accent hover:underline"
            >
              +{remainingCount} {remainingCount === 1 ? "tarea más" : "tareas más"} en la nota
            </button>
          )}
        </div>

        <TaskDetailsFooter
          noteId={element.noteId}
          noteTitle={noteTitle}
          onOpenNote={onOpenNote}
          badge={
            <span className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-muted/70 px-1.5 py-0.5 text-xs text-ink-muted">
              <ListTodo className="size-3 shrink-0" />
              <span>
                {doneCount}/{totalCount} completadas
              </span>
            </span>
          }
          tags={elTags}
          updatedAt={element.updatedAt}
        />
      </Card>
    );
  }

  const summary = summarizeElement(element);

  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-start gap-2.5">
        {element.action && (
          <button
            type="button"
            disabled={optimistic}
            aria-label={`Completar tarea: ${summary}`}
            title="Marcar como hecha"
            onClick={() => void completeTask({ id: element._id, done: true })}
            className="mt-0.5 shrink-0 text-amber-500 transition hover:text-emerald-500 disabled:opacity-50"
          >
            <Circle className="size-4" />
          </button>
        )}
        <p className="min-w-0 flex-1 line-clamp-2 break-words text-sm text-ink">{summary}</p>
      </div>

      <TaskDetailsFooter
        noteId={element.noteId}
        noteTitle={noteTitle}
        onOpenNote={onOpenNote}
        badge={
          <span className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-muted/70 px-1.5 py-0.5 text-xs text-ink-muted">
            <def.icon className="size-3 shrink-0" />
            <span>{def.label}</span>
          </span>
        }
        tags={elTags}
        updatedAt={element.updatedAt}
      />
    </Card>
  );
}

interface TaskDetailsFooterProps {
  noteId: Id<"notes">;
  noteTitle?: string;
  onOpenNote: (noteId: Id<"notes">) => void;
  badge: React.ReactNode;
  tags: Doc<"tags">[];
  updatedAt: number;
}

function TaskDetailsFooter({
  noteId,
  noteTitle,
  onOpenNote,
  badge,
  tags,
  updatedAt,
}: TaskDetailsFooterProps) {
  return (
    <footer className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-2.5 text-xs text-ink-muted">
      {badge}
      <button
        type="button"
        onClick={() => onOpenNote(noteId)}
        className="inline-flex max-w-48 items-center gap-1 rounded-md border border-border bg-surface-muted/70 px-1.5 py-0.5 text-xs text-ink-muted transition hover:text-ink"
        title={`Ir a ${noteTitle || "Sin título"}`}
      >
        <FileText className="size-3 shrink-0" />
        <span className="truncate">{noteTitle || "Sin título"}</span>
      </button>
      {tags.map((tag) => (
        <Chip key={tag._id} color={tag.color}>
          #{tag.name}
        </Chip>
      ))}
      <span className="ml-auto inline-flex items-center gap-1 text-xs text-ink-muted">
        <Clock className="size-3 shrink-0" />
        <span>{formatUpdatedAt(updatedAt)}</span>
      </span>
    </footer>
  );
}

interface CreateTaskDialogProps {
  open: boolean;
  onClose: () => void;
  notes: Doc<"notes">[];
}

function CreateTaskDialog({ open, onClose, notes }: CreateTaskDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} label="Nueva tarea" className="w-full max-w-md">
      <CreateTaskForm notes={notes} onClose={onClose} />
    </Dialog>
  );
}

function CreateTaskForm({ notes, onClose }: { notes: Doc<"notes">[]; onClose: () => void }) {
  const createElement = useCreateElement();
  const createNote = useCreateNote();
  const [text, setText] = useState("");
  const [selectedNote, setSelectedNote] = useState<string>(notes[0]?._id ?? NEW_NOTE_VALUE);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const frameId = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frameId);
  }, []);

  const effectiveNoteId =
    selectedNote === NEW_NOTE_VALUE || notes.some((n) => n._id === selectedNote)
      ? selectedNote
      : (notes[0]?._id ?? NEW_NOTE_VALUE);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || submittingRef.current) return;

    submittingRef.current = true;
    setSubmitting(true);
    setError(null);

    try {
      const targetNoteId =
        effectiveNoteId === NEW_NOTE_VALUE
          ? await createNote({ title: "Tareas" })
          : (effectiveNoteId as Id<"notes">);

      await createElement({
        noteId: targetNoteId,
        payload: {
          kind: "todo",
          items: [{ id: createId("todo"), text: trimmed, done: false }],
        },
      });
      onClose();
    } catch {
      setError("No se pudo crear la tarea. Inténtalo de nuevo.");
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-ink">Nueva tarea</h2>
        <button
          type="button"
          aria-label="Cerrar"
          onClick={onClose}
          className="rounded-lg p-1 text-ink-muted transition hover:bg-surface-muted hover:text-ink"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="new-task-text" className="block text-xs font-medium text-ink-muted">
          Descripción
        </label>
        <Input
          ref={inputRef}
          id="new-task-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="¿Qué necesitas hacer?"
          maxLength={500}
          disabled={submitting}
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="new-task-note" className="block text-xs font-medium text-ink-muted">
          Guardar en nota
        </label>
        <select
          id="new-task-note"
          value={effectiveNoteId}
          onChange={(e) => setSelectedNote(e.target.value)}
          disabled={submitting}
          className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-accent/40"
        >
          {notes.map((note) => (
            <option key={note._id} value={note._id}>
              {note.title || "Sin título"}
            </option>
          ))}
          <option value={NEW_NOTE_VALUE}>+ Crear nota nueva (&ldquo;Tareas&rdquo;)</option>
        </select>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-500">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <Button variant="outline" onClick={onClose} disabled={submitting}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" disabled={!text.trim() || submitting}>
          {submitting ? "Creando…" : "Crear tarea"}
        </Button>
      </div>
    </form>
  );
}
