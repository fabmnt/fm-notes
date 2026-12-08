import { api, type Id } from "@fm-notes/backend";
import { useQuery } from "convex/react";
import { useParams } from "react-router";
import { useRenameNote } from "../../data/mutations";
import { CaptureBar } from "../capture/capture-bar";
import { ElementList } from "../organize/element-list";

/** Una nota = un inbox. Arriba se captura, abajo se organiza. */
export function NotePage() {
  const noteId = useParams().noteId as Id<"notes">;
  const note = useQuery(api.notes.get, { id: noteId });
  const elements = useQuery(api.elements.byNote, { noteId });
  const rename = useRenameNote();

  if (note === undefined) return null;
  if (note === null) return <p className="p-6 text-ink-muted">Esta nota ya no existe.</p>;

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
      <input
        value={note.title}
        onChange={(e) => rename({ id: note._id, title: e.target.value })}
        placeholder="Sin título"
        className="w-full bg-transparent text-2xl font-semibold outline-none"
      />
      <CaptureBar noteId={note._id} />
      <ElementList elements={elements} empty="Inbox vacío. Captura lo primero que se te ocurra." />
    </div>
  );
}
