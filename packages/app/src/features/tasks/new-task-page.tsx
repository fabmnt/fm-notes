import { api, type Id } from "@fm-notes/backend";
import { createId } from "@fm-notes/core";
import { Button, Card, Input } from "@fm-notes/ui";
import { useQuery } from "convex/react";
import { ArrowLeft } from "lucide-react";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { isOptimisticId, useCreateElement, useCreateNote } from "../../data/mutations";

const NEW_NOTE_VALUE = "__new_note__";

export function NewTaskPage() {
  const navigate = useNavigate();
  const notes = useQuery(api.notes.list);
  const createElement = useCreateElement();
  const createNote = useCreateNote();

  const [text, setText] = useState("");
  const [selectedNote, setSelectedNote] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const availableNotes = useMemo(
    () => (notes ?? []).filter((n) => !isOptimisticId(n._id)),
    [notes],
  );

  useEffect(() => {
    const frameId = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frameId);
  }, []);

  const isLoadingNotes = notes === undefined;
  const effectiveNoteId =
    selectedNote !== null &&
    (selectedNote === NEW_NOTE_VALUE || availableNotes.some((n) => n._id === selectedNote))
      ? selectedNote
      : (availableNotes[0]?._id ?? NEW_NOTE_VALUE);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || isLoadingNotes || submittingRef.current) return;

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
      navigate("/");
    } catch {
      setError("No se pudo crear la tarea. Inténtalo de nuevo.");
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-6">
      <header className="space-y-3">
        <Button
          variant="ghost"
          onClick={() => navigate("/")}
          className="-ml-2 text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="size-4" />
          Volver al inicio
        </Button>
        <div>
          <h1 className="text-2xl font-semibold text-ink">Nueva tarea</h1>
          <p className="text-sm text-ink-muted">
            Agrega una tarea a una nota existente o crea una nueva nota de tareas.
          </p>
        </div>
      </header>

      <Card className="p-5 md:p-6">
        <form onSubmit={handleSubmit} className="space-y-5">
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
              disabled={submitting || isLoadingNotes}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-accent/40 disabled:opacity-60"
            >
              {isLoadingNotes ? (
                <option value={NEW_NOTE_VALUE}>Cargando notas…</option>
              ) : (
                <>
                  {availableNotes.map((note) => (
                    <option key={note._id} value={note._id}>
                      {note.title || "Sin título"}
                    </option>
                  ))}
                  <option value={NEW_NOTE_VALUE}>+ Crear nota nueva (&ldquo;Tareas&rdquo;)</option>
                </>
              )}
            </select>
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-500">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={() => navigate("/")} disabled={submitting}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={!text.trim() || submitting || isLoadingNotes}
            >
              {submitting ? "Creando…" : "Crear tarea"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
