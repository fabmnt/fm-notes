export type NoteState = "pending" | "done" | "archived";

export type NoteGroupBy = "created" | "status" | "alpha";

export interface NoteLike {
  title: string;
  archived: boolean;
  done?: boolean;
  _creationTime: number;
  updatedAt?: number;
}

export interface NoteGroup<T> {
  id: string;
  label: string;
  notes: T[];
}

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;

/** Tiempo de retención de notas y elementos en papelera antes del borrado automático. */
export const TRASH_RETENTION_DAYS = 30;
export const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * MS_PER_DAY;

/** Días restantes en papelera antes de la eliminación automática (0 si ya venció). */
export function getTrashRemainingDays(deletedAt: number, now = Date.now()): number {
  const remainingMs = deletedAt + TRASH_RETENTION_MS - now;
  if (remainingMs <= 0) return 0;
  return Math.ceil(remainingMs / MS_PER_DAY);
}

/** Estado efectivo de una nota. Si `done` no existe (documentos previos), cuenta como pendiente. */
export function getNoteState(note: Pick<NoteLike, "archived" | "done">): NoteState {
  if (note.archived) return "archived";
  return note.done ? "done" : "pending";
}

/** Indica si la nota está sin finalizar (independiente de si está archivada). */
export function isNoteUnfinished(note: Pick<NoteLike, "done">): boolean {
  return !note.done;
}

/** Indica si la nota está activa y pendiente. */
export function isNotePending(note: Pick<NoteLike, "archived" | "done">): boolean {
  return !note.archived && !note.done;
}

/** Formatea una fecha como tiempo relativo corto en español. */
export function formatRelativeTime(timestamp: number, now = Date.now()): string {
  const diffMs = Math.max(0, now - timestamp);
  const diffMin = Math.floor(diffMs / MS_PER_MINUTE);
  if (diffMin < 1) return "hace un momento";
  if (diffMin < 60) return `hace ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `hace ${diffDays} d`;

  const date = new Date(timestamp);
  const currentYear = new Date(now).getFullYear();
  const options: Intl.DateTimeFormatOptions =
    date.getFullYear() === currentYear
      ? { day: "numeric", month: "short" }
      : { day: "numeric", month: "short", year: "numeric" };
  return new Intl.DateTimeFormat("es", options).format(date);
}

function startOfDay(timestamp: number): number {
  const d = new Date(timestamp);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function creationBucket(timestamp: number, now: number): { id: string; label: string } {
  const todayStart = startOfDay(now);
  const noteDayStart = startOfDay(timestamp);
  const dayDiff = Math.round((todayStart - noteDayStart) / MS_PER_DAY);

  if (dayDiff <= 0) return { id: "today", label: "Hoy" };
  if (dayDiff === 1) return { id: "yesterday", label: "Ayer" };
  if (dayDiff < 7) return { id: "week", label: "Últimos 7 días" };
  if (dayDiff < 30) return { id: "month", label: "Últimos 30 días" };
  return { id: "older", label: "Anteriores" };
}

function alphaBucket(title: string): { id: string; label: string } {
  const display = title.trim() || "Sin título";
  const first = display[0] ?? "#";
  const normalized = first
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase();
  if (/^[A-Z]$/.test(normalized)) {
    return { id: `alpha-${normalized}`, label: normalized };
  }
  return { id: "alpha-#", label: "#" };
}

/** Agrupa y ordena notas según el criterio elegido en la barra lateral. */
export function groupNotes<T extends NoteLike>(
  notes: readonly T[],
  groupBy: NoteGroupBy,
  now = Date.now(),
): NoteGroup<T>[] {
  if (notes.length === 0) return [];

  if (groupBy === "status") {
    const sorted = [...notes].sort(
      (a, b) => (b.updatedAt ?? b._creationTime) - (a.updatedAt ?? a._creationTime),
    );
    const pending = sorted.filter((n) => !n.done);
    const done = sorted.filter((n) => Boolean(n.done));
    const groups: NoteGroup<T>[] = [];
    if (pending.length > 0) groups.push({ id: "pending", label: "Pendientes", notes: pending });
    if (done.length > 0) groups.push({ id: "done", label: "Finalizadas", notes: done });
    return groups;
  }

  if (groupBy === "alpha") {
    const sorted = [...notes].sort((a, b) => {
      const titleA = a.title.trim() || "Sin título";
      const titleB = b.title.trim() || "Sin título";
      const cmp = titleA.localeCompare(titleB, "es", { sensitivity: "base" });
      return cmp !== 0 ? cmp : b._creationTime - a._creationTime;
    });
    const map = new Map<string, NoteGroup<T>>();
    for (const note of sorted) {
      const bucket = alphaBucket(note.title);
      const existing = map.get(bucket.id);
      if (existing) existing.notes.push(note);
      else map.set(bucket.id, { id: bucket.id, label: bucket.label, notes: [note] });
    }
    return [...map.values()];
  }

  const sorted = [...notes].sort((a, b) => b._creationTime - a._creationTime);
  const map = new Map<string, NoteGroup<T>>();
  for (const note of sorted) {
    const bucket = creationBucket(note._creationTime, now);
    const existing = map.get(bucket.id);
    if (existing) existing.notes.push(note);
    else map.set(bucket.id, { id: bucket.id, label: bucket.label, notes: [note] });
  }
  return [...map.values()];
}
