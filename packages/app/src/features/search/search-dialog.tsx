import { api, type Id } from "@fm-notes/backend";
import { Dialog } from "@fm-notes/ui";
import { useQuery } from "convex/react";
import { Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { ViewErrorBoundary } from "../../layout/view-error-boundary";
import { ElementList } from "../organize/element-list";

interface SearchDialogProps {
  open: boolean;
  onClose: () => void;
}

/** Modal de búsqueda de texto completo sobre todas las notas. */
export function SearchDialog({ open, onClose }: SearchDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      label="Buscar"
      className="mt-[8vh] mb-auto w-2xl bg-surface dark:bg-surface"
    >
      <ViewErrorBoundary key={String(open)} onClose={onClose}>
        <SearchContent open={open} onClose={onClose} />
      </ViewErrorBoundary>
    </Dialog>
  );
}

function SearchContent({ open, onClose }: SearchDialogProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const trimmed = query.trim();
  const elements = useQuery(api.elements.search, open && trimmed ? { q: trimmed } : "skip");
  const notes = useQuery(api.notes.list, open ? {} : "skip");

  const noteTitles = useMemo(() => new Map(notes?.map((n) => [n._id, n.title])), [notes]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  const handleOpenNote = (noteId: Id<"notes">) => {
    onClose();
    navigate(`/notes/${noteId}`);
  };

  return (
    <div className="flex max-h-[80vh] flex-col">
      <div className="flex shrink-0 items-center gap-2.5 border-b border-border px-4 py-3">
        <Search className="size-4 shrink-0 text-ink-muted" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar en textos, enlaces, tablas y tareas…"
          className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted [&::-webkit-search-cancel-button]:hidden"
        />
        <button
          type="button"
          aria-label="Limpiar búsqueda"
          onClick={() => {
            setQuery("");
            inputRef.current?.focus();
          }}
          className="rounded p-1 text-ink-muted transition hover:bg-surface-muted hover:text-ink"
          style={{ visibility: query ? "visible" : "hidden" }}
        >
          <X className="size-3.5" />
        </button>
        <button
          type="button"
          aria-label="Cerrar búsqueda"
          title="Cerrar (Esc)"
          onClick={onClose}
          className="rounded p-1 text-ink-muted transition hover:bg-surface-muted hover:text-ink"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4 [scrollbar-gutter:stable_both-edges]">
        {trimmed ? (
          <ElementList
            elements={notes && elements}
            empty="Sin resultados."
            noteTitles={noteTitles}
            onOpenNote={handleOpenNote}
          />
        ) : (
          <p className="py-10 text-center text-sm text-ink-muted">
            Escribe para buscar en todas tus notas.
          </p>
        )}
      </div>
    </div>
  );
}
