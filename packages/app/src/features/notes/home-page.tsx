import { api, type Id, type NoteHomeMeta } from "@fm-notes/backend";
import { hasPendingWork, isNoteUnfinished } from "@fm-notes/core";
import { Button, Card, cn } from "@fm-notes/ui";
import { useQuery } from "convex/react";
import { Archive, CheckCircle2, Circle, FileText, ListTodo, Plus, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useCreateNote } from "../../data/mutations";
import { useMainScrollRef, useRememberScroll } from "../../data/scroll-memory";
import { HomeNoteCard } from "./home-note-card";
import { HomeTaskCard } from "./home-task-card";
import { TagFilterPopover } from "./tag-filter-popover";

type HomeTab = "notes" | "tasks";

export function HomePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const mainScrollRef = useMainScrollRef();
  const createNote = useCreateNote();

  const activeTab: HomeTab = searchParams.get("tab") === "tasks" ? "tasks" : "notes";
  const onlyPending = searchParams.get("pending") === "1";
  const showArchived = searchParams.get("archived") === "1";
  const rawTagParam = searchParams.get("tag");

  const activeNotes = useQuery(api.notes.list);
  const archivedNotes = useQuery(api.notes.archived);
  const homeMeta = useQuery(api.notes.homeMeta);
  const activeTasks = useQuery(api.elements.tasks);
  const archivedElements = useQuery(api.elements.archived);
  const tagsQuery = useQuery(api.tags.list);
  const tags = tagsQuery ?? [];
  const [creatingNote, setCreatingNote] = useState(false);
  const creatingNoteRef = useRef(false);

  const selectedTagId = useMemo<Id<"tags"> | null>(() => {
    if (!rawTagParam) return null;
    const match = tags.find((t) => t._id === rawTagParam);
    return match ? match._id : null;
  }, [rawTagParam, tags]);

  useEffect(() => {
    if (tagsQuery === undefined || !rawTagParam) return;
    if (tagsQuery.some((t) => t._id === rawTagParam)) return;
    const next = new URLSearchParams(searchParams);
    next.delete("tag");
    setSearchParams(next, { replace: true });
  }, [rawTagParam, searchParams, setSearchParams, tagsQuery]);

  const isLoading =
    activeNotes === undefined ||
    archivedNotes === undefined ||
    homeMeta === undefined ||
    (showArchived ? archivedElements === undefined : activeTasks === undefined);

  const scrollKey = `route:/${searchParams.toString() ? `?${searchParams.toString()}` : ""}`;
  useRememberScroll(mainScrollRef, scrollKey, !isLoading);

  const updateParams = (patch: {
    tab?: HomeTab;
    pending?: boolean;
    archived?: boolean;
    tag?: Id<"tags"> | null;
  }) => {
    const next = new URLSearchParams(searchParams);
    if (patch.tab !== undefined) {
      if (patch.tab === "tasks") next.set("tab", "tasks");
      else next.delete("tab");
    }
    if (patch.pending !== undefined) {
      if (patch.pending) next.set("pending", "1");
      else next.delete("pending");
    }
    if (patch.archived !== undefined) {
      if (patch.archived) next.set("archived", "1");
      else next.delete("archived");
    }
    if (patch.tag !== undefined) {
      if (patch.tag) next.set("tag", patch.tag);
      else next.delete("tag");
    }
    setSearchParams(next, { replace: true });
  };

  const clearAllFilters = () => {
    const next = new URLSearchParams();
    if (activeTab === "tasks") next.set("tab", "tasks");
    setSearchParams(next, { replace: true });
  };

  const metaByNoteId = useMemo(() => {
    const map = new Map<Id<"notes">, NoteHomeMeta>();
    for (const entry of homeMeta ?? []) {
      map.set(entry.noteId, entry);
    }
    return map;
  }, [homeMeta]);

  const noteTitles = useMemo(() => {
    const map = new Map<Id<"notes">, string>();
    for (const note of [...(activeNotes ?? []), ...(archivedNotes ?? [])]) {
      map.set(note._id, note.title || "Sin título");
    }
    return map;
  }, [activeNotes, archivedNotes]);

  const archivedNoteIds = useMemo(
    () => new Set((archivedNotes ?? []).map((n) => n._id)),
    [archivedNotes],
  );

  const filteredNotes = useMemo(() => {
    const base = showArchived ? (archivedNotes ?? []) : (activeNotes ?? []);
    return base.filter((note) => {
      if (onlyPending && !isNoteUnfinished(note)) return false;
      if (selectedTagId) {
        const meta = metaByNoteId.get(note._id);
        if (!meta?.tagIds.includes(selectedTagId)) return false;
      }
      return true;
    });
  }, [activeNotes, archivedNotes, metaByNoteId, onlyPending, selectedTagId, showArchived]);

  const filteredElements = useMemo(() => {
    const base = showArchived
      ? (archivedElements ?? [])
      : (activeTasks ?? []).filter((el) => !archivedNoteIds.has(el.noteId));
    return base.filter((el) => {
      if (onlyPending) {
        const matchesPending = showArchived ? hasPendingWork(el) : el.pending;
        if (!matchesPending) return false;
      }
      if (selectedTagId && !el.tagIds.includes(selectedTagId)) return false;
      return true;
    });
  }, [activeTasks, archivedElements, archivedNoteIds, onlyPending, selectedTagId, showArchived]);

  const hasActiveFilters = onlyPending || showArchived || selectedTagId !== null;

  const handleCreateNote = async () => {
    if (creatingNoteRef.current) return;
    creatingNoteRef.current = true;
    setCreatingNote(true);
    try {
      const id = await createNote({});
      navigate(`/notes/${id}`);
    } finally {
      creatingNoteRef.current = false;
      setCreatingNote(false);
    }
  };

  const handleToggleTagFilter = (tagId: Id<"tags">) => {
    updateParams({ tag: selectedTagId === tagId ? null : tagId });
  };

  const tasksTabLabel = showArchived ? "Elementos" : "Tareas";

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-ink">Inicio</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" disabled={creatingNote} onClick={handleCreateNote}>
            <FileText className="size-4" />
            Nueva nota
          </Button>
          <Button variant="primary" onClick={() => navigate("/tasks/new")}>
            <Plus className="size-4" />
            Nueva tarea
          </Button>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-3">
        <div
          role="tablist"
          aria-label="Secciones de inicio"
          className="inline-flex rounded-lg border border-border bg-surface-muted/70 p-0.5"
        >
          <button
            type="button"
            role="tab"
            id="home-tab-notes"
            aria-selected={activeTab === "notes"}
            aria-controls="home-panel-notes"
            onClick={() => updateParams({ tab: "notes" })}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition",
              activeTab === "notes"
                ? "bg-surface text-ink shadow-2xs dark:bg-surface-elevated"
                : "text-ink-muted hover:text-ink",
            )}
          >
            <FileText className="size-3.5 shrink-0" />
            <span>Notas</span>
          </button>
          <button
            type="button"
            role="tab"
            id="home-tab-tasks"
            aria-selected={activeTab === "tasks"}
            aria-controls="home-panel-tasks"
            onClick={() => updateParams({ tab: "tasks" })}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition",
              activeTab === "tasks"
                ? "bg-surface text-ink shadow-2xs dark:bg-surface-elevated"
                : "text-ink-muted hover:text-ink",
            )}
          >
            <ListTodo className="size-3.5 shrink-0" />
            <span>{tasksTabLabel}</span>
          </button>
        </div>

        <section aria-label="Filtros" className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={onlyPending}
            onClick={() => updateParams({ pending: !onlyPending })}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition",
              onlyPending
                ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                : "border-border bg-surface text-ink-muted hover:bg-surface-muted hover:text-ink",
            )}
          >
            <Circle className="size-3.5 shrink-0" />
            <span>Pendientes</span>
          </button>

          <button
            type="button"
            aria-pressed={showArchived}
            onClick={() => updateParams({ archived: !showArchived })}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition",
              showArchived
                ? "border-accent/40 bg-accent/15 text-accent"
                : "border-border bg-surface text-ink-muted hover:bg-surface-muted hover:text-ink",
            )}
          >
            <Archive className="size-3.5 shrink-0" />
            <span>Archivadas</span>
          </button>

          <TagFilterPopover
            tags={tags}
            selectedTagId={selectedTagId}
            onSelect={(tagId) => updateParams({ tag: tagId })}
          />

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium text-ink-muted transition hover:bg-surface-muted hover:text-ink"
            >
              <X className="size-3.5 shrink-0" />
              <span>Limpiar</span>
            </button>
          )}
        </section>
      </div>

      {isLoading ? (
        <p role="status" className="py-12 text-center text-sm text-ink-muted">
          Cargando…
        </p>
      ) : activeTab === "notes" ? (
        <div role="tabpanel" id="home-panel-notes" aria-labelledby="home-tab-notes">
          {filteredNotes.length === 0 ? (
            <EmptyTabState
              kind="notes"
              showArchived={showArchived}
              hasActiveFilters={hasActiveFilters}
              onClearFilters={clearAllFilters}
              onCreateNote={handleCreateNote}
              onCreateTask={() => navigate("/tasks/new")}
            />
          ) : (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {filteredNotes.map((note) => (
                <li key={note._id}>
                  <HomeNoteCard
                    note={note}
                    meta={metaByNoteId.get(note._id)}
                    tags={tags}
                    onOpenNote={(noteId) => navigate(`/notes/${noteId}`)}
                    onSelectTag={handleToggleTagFilter}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div role="tabpanel" id="home-panel-tasks" aria-labelledby="home-tab-tasks">
          {filteredElements.length === 0 ? (
            <EmptyTabState
              kind="tasks"
              showArchived={showArchived}
              hasActiveFilters={hasActiveFilters}
              onClearFilters={clearAllFilters}
              onCreateNote={handleCreateNote}
              onCreateTask={() => navigate("/tasks/new")}
            />
          ) : (
            <ul className="space-y-3">
              {filteredElements.map((element) => (
                <li key={element._id}>
                  <HomeTaskCard
                    element={element}
                    tags={tags}
                    noteTitle={noteTitles.get(element.noteId)}
                    onlyPending={onlyPending}
                    onOpenNote={(noteId) => navigate(`/notes/${noteId}`)}
                    onSelectTag={handleToggleTagFilter}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

interface EmptyTabStateProps {
  kind: HomeTab;
  showArchived: boolean;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  onCreateNote: () => void;
  onCreateTask: () => void;
}

function EmptyTabState({
  kind,
  showArchived,
  hasActiveFilters,
  onClearFilters,
  onCreateNote,
  onCreateTask,
}: EmptyTabStateProps) {
  const title = showArchived
    ? kind === "notes"
      ? "No hay notas archivadas"
      : "No hay elementos archivados"
    : hasActiveFilters
      ? kind === "notes"
        ? "No hay notas que coincidan con los filtros"
        : "No hay tareas que coincidan con los filtros"
      : kind === "notes"
        ? "Todavía no tienes notas"
        : "Todavía no tienes tareas";

  const description = hasActiveFilters
    ? "Prueba ajustando o limpiando los filtros para ver más elementos."
    : kind === "notes"
      ? "Crea una nota para empezar a capturar ideas y elementos."
      : "Crea una tarea o marca un elemento como tarea dentro de una nota.";

  return (
    <Card className="flex flex-col items-center gap-3 py-12 text-center">
      {showArchived ? (
        <Archive className="size-10 text-ink-muted" />
      ) : (
        <CheckCircle2 className="size-10 text-ink-muted" />
      )}
      <div className="space-y-1">
        <p className="font-medium text-ink">{title}</p>
        <p className="text-sm text-ink-muted">{description}</p>
      </div>
      {hasActiveFilters ? (
        <Button variant="outline" onClick={onClearFilters}>
          Limpiar filtros
        </Button>
      ) : kind === "notes" ? (
        <Button variant="secondary" onClick={onCreateNote}>
          <FileText className="size-4" />
          Nueva nota
        </Button>
      ) : (
        <Button variant="primary" onClick={onCreateTask}>
          <Plus className="size-4" />
          Nueva tarea
        </Button>
      )}
    </Card>
  );
}
