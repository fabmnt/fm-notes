import { api, type Doc, type ElementView, type Id } from "@fm-notes/backend";
import { formatRelativeTime, getTrashRemainingDays, TRASH_RETENTION_DAYS } from "@fm-notes/core";
import { getElementDefinition } from "@fm-notes/elements";
import { Button, Card, Chip } from "@fm-notes/ui";
import { useQuery } from "convex/react";
import { FileText, RotateCcw, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { ConfirmDialog } from "../../components/confirm-dialog";
import {
  useEmptyTrash,
  usePermanentRemoveElement,
  usePermanentRemoveNote,
  useRestoreElement,
  useRestoreNote,
} from "../../data/mutations";
import { useMainScrollRef, useRememberScroll } from "../../data/scroll-memory";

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

function formatRemainingDays(deletedAt?: number): string {
  if (deletedAt === undefined) return `Se eliminará en ${TRASH_RETENTION_DAYS} días`;
  const days = getTrashRemainingDays(deletedAt);
  if (days <= 0) return "Se eliminará pronto";
  if (days === 1) return "Se eliminará en 1 día";
  return `Se eliminará en ${days} días`;
}

type PendingPermanentDelete =
  | { kind: "note"; note: Doc<"notes"> }
  | { kind: "element"; element: ElementView }
  | { kind: "empty" }
  | null;

export function TrashPage() {
  const mainScrollRef = useMainScrollRef();
  const trashedNotes = useQuery(api.notes.trashed);
  const trashedElements = useQuery(api.elements.trashed);
  const activeNotes = useQuery(api.notes.list);
  const archivedNotes = useQuery(api.notes.archived);
  const tags = useQuery(api.tags.list) ?? [];

  const restoreNote = useRestoreNote();
  const permanentRemoveNote = usePermanentRemoveNote();
  const restoreElement = useRestoreElement();
  const permanentRemoveElement = usePermanentRemoveElement();
  const emptyTrash = useEmptyTrash();

  const [pendingDelete, setPendingDelete] = useState<PendingPermanentDelete>(null);

  const isLoading = trashedNotes === undefined || trashedElements === undefined;
  useRememberScroll(mainScrollRef, "route:/trash", !isLoading);

  const noteTitles = useMemo(() => {
    const map = new Map<Id<"notes">, string>();
    for (const note of [
      ...(activeNotes ?? []),
      ...(archivedNotes ?? []),
      ...(trashedNotes ?? []),
    ]) {
      map.set(note._id, note.title || "Sin título");
    }
    return map;
  }, [activeNotes, archivedNotes, trashedNotes]);

  const notes = trashedNotes ?? [];
  const elements = trashedElements ?? [];
  const totalCount = notes.length + elements.length;

  const confirmCopy = (() => {
    if (!pendingDelete) return null;
    if (pendingDelete.kind === "empty") {
      return {
        title: "¿Vaciar papelera?",
        description:
          "Se eliminarán definitivamente todas las notas y elementos de la papelera. Esta acción no se puede deshacer.",
        confirmLabel: "Vaciar papelera",
      };
    }
    if (pendingDelete.kind === "note") {
      const title = pendingDelete.note.title || "Sin título";
      return {
        title: "¿Eliminar nota definitivamente?",
        description: `La nota "${title}" y todos sus elementos se eliminarán de forma permanente. Esta acción no se puede deshacer.`,
        confirmLabel: "Eliminar definitivamente",
      };
    }
    return {
      title: "¿Eliminar elemento definitivamente?",
      description:
        "Este elemento se eliminará de forma permanente junto con sus archivos asociados. Esta acción no se puede deshacer.",
      confirmLabel: "Eliminar definitivamente",
    };
  })();

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    const action = pendingDelete;
    setPendingDelete(null);
    if (action.kind === "empty") {
      void emptyTrash({});
    } else if (action.kind === "note") {
      void permanentRemoveNote({ id: action.note._id });
    } else {
      void permanentRemoveElement({ id: action.element._id });
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-ink">Papelera</h1>
          <p className="text-sm text-ink-muted">
            Las notas y elementos en la papelera se eliminan automáticamente después de{" "}
            {TRASH_RETENTION_DAYS} días.
          </p>
        </div>

        {totalCount > 0 && (
          <Button
            variant="outline"
            className="border-red-500/30 text-red-500 hover:bg-red-500/10"
            onClick={() => setPendingDelete({ kind: "empty" })}
          >
            <Trash2 className="size-4" />
            Vaciar papelera
          </Button>
        )}
      </header>

      {isLoading ? (
        <p role="status" className="py-12 text-center text-sm text-ink-muted">
          Cargando…
        </p>
      ) : totalCount === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-12 text-center">
          <Trash2 className="size-10 text-ink-muted" />
          <div className="space-y-1">
            <p className="font-medium text-ink">La papelera está vacía</p>
            <p className="text-sm text-ink-muted">
              Las notas y elementos que elimines se guardarán aquí durante {TRASH_RETENTION_DAYS}{" "}
              días antes de borrarse definitivamente.
            </p>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          {notes.length > 0 && (
            <section className="space-y-3" aria-label="Notas en la papelera">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Notas ({notes.length})
              </h2>
              <ul className="space-y-2.5">
                {notes.map((note) => (
                  <li key={note._id}>
                    <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <FileText className="size-4 shrink-0 text-ink-muted" />
                          <p className="truncate text-sm font-semibold text-ink">
                            {note.title || "Sin título"}
                          </p>
                        </div>
                        <p className="text-xs text-ink-muted">
                          {note.deletedAt !== undefined
                            ? `Eliminada ${formatRelativeTime(note.deletedAt)}`
                            : "En papelera"}
                          {" · "}
                          {formatRemainingDays(note.deletedAt)}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          variant="outline"
                          className="px-2.5 py-1.5 text-xs"
                          onClick={() => void restoreNote({ id: note._id })}
                        >
                          <RotateCcw className="size-3.5" />
                          Restaurar
                        </Button>
                        <Button
                          variant="outline"
                          className="border-red-500/30 px-2.5 py-1.5 text-xs text-red-500 hover:bg-red-500/10"
                          onClick={() => setPendingDelete({ kind: "note", note })}
                        >
                          <Trash2 className="size-3.5" />
                          Eliminar definitivamente
                        </Button>
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {elements.length > 0 && (
            <section className="space-y-3" aria-label="Elementos en la papelera">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Elementos ({elements.length})
              </h2>
              <ul className="space-y-2.5">
                {elements.map((element) => {
                  const def = getElementDefinition(element.payload.kind);
                  const elTags = tags.filter((t) => element.tagIds.includes(t._id));
                  const parentTitle = noteTitles.get(element.noteId);

                  return (
                    <li key={element._id}>
                      <Card className="space-y-3 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                              <def.icon className="size-3.5 shrink-0" />
                              <span>{def.label}</span>
                              {parentTitle && (
                                <span className="inline-flex max-w-48 items-center gap-1 rounded-md border border-border bg-surface-muted/70 px-1.5 py-0.5 text-xs text-ink-muted">
                                  <FileText className="size-3 shrink-0" />
                                  <span className="truncate">{parentTitle}</span>
                                </span>
                              )}
                            </div>
                            <p className="line-clamp-2 break-words text-sm text-ink">
                              {summarizeElement(element)}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {elTags.map((tag) => (
                                <Chip key={tag._id} color={tag.color}>
                                  #{tag.name}
                                </Chip>
                              ))}
                              <span className="text-xs text-ink-muted">
                                {element.deletedAt !== undefined
                                  ? `Eliminado ${formatRelativeTime(element.deletedAt)}`
                                  : "En papelera"}
                                {" · "}
                                {formatRemainingDays(element.deletedAt)}
                              </span>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <Button
                              variant="outline"
                              className="px-2.5 py-1.5 text-xs"
                              onClick={() => void restoreElement({ id: element._id })}
                            >
                              <RotateCcw className="size-3.5" />
                              Restaurar
                            </Button>
                            <Button
                              variant="outline"
                              className="border-red-500/30 px-2.5 py-1.5 text-xs text-red-500 hover:bg-red-500/10"
                              onClick={() => setPendingDelete({ kind: "element", element })}
                            >
                              <Trash2 className="size-3.5" />
                              Eliminar definitivamente
                            </Button>
                          </div>
                        </div>
                      </Card>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmCopy !== null}
        title={confirmCopy?.title ?? ""}
        description={confirmCopy?.description ?? ""}
        confirmLabel={confirmCopy?.confirmLabel ?? "Eliminar"}
        variant="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
