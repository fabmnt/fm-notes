import { api, type Id, type NoteHomeMeta } from "@fm-notes/backend";
import { hasPendingWork, isNoteUnfinished } from "@fm-notes/core";
import { Button, Card, Chip, cn } from "@fm-notes/ui";
import { useQuery } from "convex/react";
import { Archive, CheckCircle2, Circle, FileText, Hash, Plus, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useCreateNote } from "../../data/mutations";
import { useMainScrollRef, useRememberScroll } from "../../data/scroll-memory";
import { HomeNoteCard } from "./home-note-card";
import { HomeTaskCard } from "./home-task-card";

export function HomePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const mainScrollRef = useMainScrollRef();
  const createNote = useCreateNote();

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

  const updateFilter = (patch: {
    pending?: boolean;
    archived?: boolean;
    tag?: Id<"tags"> | null;
  }) => {
    const next = new URLSearchParams(searchParams);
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
    setSearchParams(new URLSearchParams(), { replace: true });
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
  const totalMatches = filteredNotes.length + filteredElements.length;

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

  const subtitle = isLoading
    ? "Cargando tus notas y tareas…"
    : buildSubtitle(filteredNotes.length, filteredElements.length, showArchived, onlyPending);

  const handleToggleTagFilter = (tagId: Id<"tags">) => {
    updateFilter({ tag: selectedTagId === tagId ? null : tagId });
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-ink">Inicio</h1>
          <p className="text-sm text-ink-muted">{subtitle}</p>
        </div>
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

      <section aria-label="Filtros" className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={onlyPending}
            onClick={() => updateFilter({ pending: !onlyPending })}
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
            onClick={() => updateFilter({ archived: !showArchived })}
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

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium text-ink-muted transition hover:bg-surface-muted hover:text-ink"
            >
              <X className="size-3.5 shrink-0" />
              <span>Limpiar filtros</span>
            </button>
          )}
        </div>

        {tags.length > 0 && (
          <fieldset
            aria-label="Filtrar por etiqueta"
            className="flex flex-wrap items-center gap-1.5 border-0 p-0"
          >
            <span className="mr-0.5 inline-flex items-center gap-1 text-xs text-ink-muted">
              <Hash className="size-3.5" />
              <span>Etiqueta:</span>
            </span>
            {tags.map((tag) => {
              const active = selectedTagId === tag._id;
              return (
                <button
                  key={tag._id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleToggleTagFilter(tag._id)}
                  className={cn(
                    "rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                    active
                      ? "ring-2 ring-accent ring-offset-1 ring-offset-surface"
                      : "opacity-80 hover:opacity-100",
                  )}
                >
                  <Chip color={tag.color}>#{tag.name}</Chip>
                </button>
              );
            })}
          </fieldset>
        )}
      </section>

      {isLoading ? (
        <p role="status" className="py-12 text-center text-sm text-ink-muted">
          Cargando notas y tareas…
        </p>
      ) : totalMatches === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-12 text-center">
          {showArchived ? (
            <Archive className="size-10 text-ink-muted" />
          ) : (
            <CheckCircle2 className="size-10 text-ink-muted" />
          )}
          <div className="space-y-1">
            <p className="font-medium text-ink">
              {showArchived
                ? "No hay notas ni elementos archivados"
                : hasActiveFilters
                  ? "No hay coincidencias con estos filtros"
                  : "Todavía no tienes notas ni tareas"}
            </p>
            <p className="text-sm text-ink-muted">
              {hasActiveFilters
                ? "Prueba ajustando o limpiando los filtros para ver más elementos."
                : "Crea una nota o una tarea para empezar a organizar tu día."}
            </p>
          </div>
          {hasActiveFilters ? (
            <Button variant="outline" onClick={clearAllFilters}>
              Limpiar filtros
            </Button>
          ) : (
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="secondary" onClick={handleCreateNote}>
                <FileText className="size-4" />
                Nueva nota
              </Button>
              <Button variant="primary" onClick={() => navigate("/tasks/new")}>
                <Plus className="size-4" />
                Nueva tarea
              </Button>
            </div>
          )}
        </Card>
      ) : (
        <div className="space-y-8">
          {filteredNotes.length > 0 && (
            <section aria-label="Notas" className="space-y-3">
              <header className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
                  {showArchived ? "Notas archivadas" : "Notas"} ({filteredNotes.length})
                </h2>
              </header>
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
            </section>
          )}

          {filteredElements.length > 0 && (
            <section
              aria-label={showArchived ? "Elementos archivados" : "Tareas"}
              className="space-y-3"
            >
              <header className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
                  {showArchived ? "Elementos archivados" : "Tareas"} ({filteredElements.length})
                </h2>
              </header>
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
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function buildSubtitle(
  noteCount: number,
  elementCount: number,
  showArchived: boolean,
  onlyPending: boolean,
): string {
  const noteLabel = noteCount === 1 ? "1 nota" : `${noteCount} notas`;
  const elementWord = showArchived
    ? elementCount === 1
      ? "1 elemento"
      : `${elementCount} elementos`
    : elementCount === 1
      ? "1 tarea"
      : `${elementCount} tareas`;

  if (showArchived && onlyPending) return `${noteLabel} y ${elementWord} archivados pendientes`;
  if (showArchived) return `${noteLabel} y ${elementWord} archivados`;
  if (onlyPending) return `${noteLabel} y ${elementWord} pendientes`;
  return `${noteLabel} · ${elementWord}`;
}
