import type { Doc, ElementView, Id } from "@fm-notes/backend";
import { formatRelativeTime } from "@fm-notes/core";
import { getElementDefinition } from "@fm-notes/elements";
import { Card, Chip, cn } from "@fm-notes/ui";
import {
  Archive,
  ArchiveRestore,
  Circle,
  CircleCheck,
  Clock,
  FileText,
  ListTodo,
  Trash2,
} from "lucide-react";
import type { ReactNode } from "react";
import {
  isOptimisticId,
  useArchiveElement,
  useCompleteTask,
  useRemoveElement,
  useUnarchiveElement,
  useUpdatePayload,
} from "../../data/mutations";

const MAX_VISIBLE_TODO_ITEMS = 4;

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

interface HomeTaskCardProps {
  element: ElementView;
  tags: readonly Doc<"tags">[];
  noteTitle?: string;
  onlyPending: boolean;
  onOpenNote: (noteId: Id<"notes">) => void;
  onSelectTag: (tagId: Id<"tags">) => void;
}

/** Tarjeta de tarea o elemento archivado para el inicio, con acciones rápidas de estado y archivo. */
export function HomeTaskCard({
  element,
  tags,
  noteTitle,
  onlyPending,
  onOpenNote,
  onSelectTag,
}: HomeTaskCardProps) {
  const updatePayload = useUpdatePayload();
  const completeTask = useCompleteTask();
  const archiveElement = useArchiveElement();
  const unarchiveElement = useUnarchiveElement();
  const removeElement = useRemoveElement();

  const def = getElementDefinition(element.payload.kind);
  const elTags = tags.filter((t) => element.tagIds.includes(t._id));
  const optimistic = isOptimisticId(element._id);
  const isArchived = element.status === "archived";

  const quickActions = !optimistic && (
    <div className="flex shrink-0 items-center gap-1">
      {isArchived ? (
        <>
          <button
            type="button"
            onClick={() => void unarchiveElement({ id: element._id })}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-elevated px-2 py-1 text-xs font-medium text-ink transition hover:bg-surface-muted"
          >
            <ArchiveRestore className="size-3.5" />
            <span>Desarchivar</span>
          </button>
          <button
            type="button"
            aria-label="Eliminar elemento"
            title="Eliminar elemento"
            onClick={() => void removeElement({ id: element._id })}
            className="rounded-md p-1.5 text-ink-muted transition hover:bg-red-500/10 hover:text-red-500"
          >
            <Trash2 className="size-3.5" />
          </button>
        </>
      ) : (
        <button
          type="button"
          aria-label="Archivar elemento"
          title="Archivar elemento"
          onClick={() => void archiveElement({ id: element._id })}
          className="rounded-md p-1.5 text-ink-muted transition hover:bg-surface-muted hover:text-ink"
        >
          <Archive className="size-3.5" />
        </button>
      )}
    </div>
  );

  if (element.payload.kind === "todo") {
    const items = element.payload.items;
    const totalCount = items.length;
    const doneCount = items.filter((item) => item.done).length;
    const pendingItems = items.filter((item) => !item.done);
    const displaySource = onlyPending || pendingItems.length > 0 ? pendingItems : items;
    const visibleItems = displaySource.slice(0, MAX_VISIBLE_TODO_ITEMS);
    const remainingCount = displaySource.length - visibleItems.length;

    const toggleTodoItem = (itemId: string) => {
      if (optimistic) return;
      const nextItems = items.map((item) =>
        item.id === itemId ? { ...item, done: !item.done } : item,
      );
      void updatePayload({ id: element._id, payload: { kind: "todo", items: nextItems } });
    };

    return (
      <Card className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-2">
            {visibleItems.length === 0 ? (
              <p className="text-sm text-ink-muted">Lista de tareas vacía</p>
            ) : (
              visibleItems.map((item) => (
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
                  <span
                    className={cn(
                      "min-w-0 flex-1 break-words",
                      item.done && "text-ink-muted line-through",
                    )}
                  >
                    {item.text}
                  </span>
                </label>
              ))
            )}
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
          {quickActions}
        </div>

        <TaskDetailsFooter
          noteId={element.noteId}
          noteTitle={noteTitle}
          onOpenNote={onOpenNote}
          onSelectTag={onSelectTag}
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
  const isDone = Boolean(element.action?.done);

  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-start gap-2.5">
        {element.action && !isArchived && (
          <button
            type="button"
            disabled={optimistic}
            aria-label={
              isDone ? `Marcar como pendiente: ${summary}` : `Completar tarea: ${summary}`
            }
            title={isDone ? "Marcar como pendiente" : "Marcar como hecha"}
            onClick={() => void completeTask({ id: element._id, done: !isDone })}
            className={cn(
              "mt-0.5 shrink-0 transition disabled:opacity-50",
              isDone
                ? "text-emerald-500 hover:text-amber-500"
                : "text-amber-500 hover:text-emerald-500",
            )}
          >
            {isDone ? <CircleCheck className="size-4" /> : <Circle className="size-4" />}
          </button>
        )}
        <p
          className={cn(
            "min-w-0 flex-1 line-clamp-2 break-words text-sm text-ink",
            isDone && "text-ink-muted line-through",
          )}
        >
          {summary}
        </p>
        {quickActions}
      </div>

      <TaskDetailsFooter
        noteId={element.noteId}
        noteTitle={noteTitle}
        onOpenNote={onOpenNote}
        onSelectTag={onSelectTag}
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
  onSelectTag: (tagId: Id<"tags">) => void;
  badge: ReactNode;
  tags: Doc<"tags">[];
  updatedAt: number;
}

function TaskDetailsFooter({
  noteId,
  noteTitle,
  onOpenNote,
  onSelectTag,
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
      <span className="ml-auto inline-flex items-center gap-1 text-xs text-ink-muted">
        <Clock className="size-3 shrink-0" />
        <span>{formatRelativeTime(updatedAt)}</span>
      </span>
    </footer>
  );
}
