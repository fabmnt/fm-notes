import { api, type Doc, type Id } from "@fm-notes/backend";
import { formatRelativeTime, getNoteState, groupNotes, type NoteGroupBy } from "@fm-notes/core";
import { Button, cn } from "@fm-notes/ui";
import { useQuery } from "convex/react";
import {
  Check,
  FileText,
  Hash,
  Home,
  Monitor,
  Moon,
  Pencil,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { type ReactNode, useMemo, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router";
import { isOptimisticId, useCreateNote, useRemoveNote, useRemoveTag } from "../data/mutations";
import { TagDialog } from "../features/tags/tag-dialog";
import { VersionStatus } from "../features/updates/version-status";
import { type ThemePreference, useTheme } from "../providers/theme";
import { ViewErrorBoundary } from "./view-error-boundary";

const GROUP_BY_STORAGE_KEY = "fm-notes:notes-group-by";

const GROUP_BY_OPTIONS: readonly { value: NoteGroupBy; label: string }[] = [
  { value: "created", label: "Fecha" },
  { value: "status", label: "Estado" },
  { value: "alpha", label: "A-Z" },
];

function isNoteGroupBy(value: unknown): value is NoteGroupBy {
  return value === "created" || value === "status" || value === "alpha";
}

function readStoredGroupBy(): NoteGroupBy {
  try {
    const raw = window.localStorage.getItem(GROUP_BY_STORAGE_KEY);
    return isNoteGroupBy(raw) ? raw : "created";
  } catch {
    return "created";
  }
}

interface SidebarProps {
  /** Only used below the `md` breakpoint, where the sidebar is an overlay drawer. */
  isOpen: boolean;
  onNavigate: () => void;
  onOpenSearch: () => void;
}

export function Sidebar({ isOpen, onNavigate, onOpenSearch }: SidebarProps) {
  const location = useLocation();
  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col gap-4 overflow-y-auto border-r border-border bg-surface-muted p-3 transition-transform",
        "md:static md:translate-x-0",
        isOpen ? "translate-x-0" : "-translate-x-full",
      )}
    >
      <ViewErrorBoundary key={location.pathname} onClose={isOpen ? onNavigate : undefined}>
        <SidebarContent onNavigate={onNavigate} onOpenSearch={onOpenSearch} />
      </ViewErrorBoundary>
    </aside>
  );
}

function SidebarContent({ onNavigate, onOpenSearch }: Omit<SidebarProps, "isOpen">) {
  const navigate = useNavigate();
  const location = useLocation();
  const notes = useQuery(api.notes.list);
  const tags = useQuery(api.tags.list) ?? [];
  const createNote = useCreateNote();
  const removeNote = useRemoveNote();
  const removeTag = useRemoveTag();

  const [groupBy, setGroupByState] = useState<NoteGroupBy>(readStoredGroupBy);
  const [creatingNote, setCreatingNote] = useState(false);
  const creatingNoteRef = useRef(false);
  const [confirmDeleteNoteId, setConfirmDeleteNoteId] = useState<Id<"notes"> | null>(null);
  const [confirmDeleteTagId, setConfirmDeleteTagId] = useState<Id<"tags"> | null>(null);
  const [tagDialogState, setTagDialogState] = useState<
    { open: false; tag: null } | { open: true; tag: Doc<"tags"> | null }
  >({ open: false, tag: null });

  const setGroupBy = (next: NoteGroupBy) => {
    setGroupByState(next);
    try {
      window.localStorage.setItem(GROUP_BY_STORAGE_KEY, next);
    } catch {
      // Modo privado o almacenamiento bloqueado: el estado sigue activo en memoria.
    }
  };

  const groupedNotes = useMemo(() => (notes ? groupNotes(notes, groupBy) : []), [notes, groupBy]);

  const newNote = async () => {
    if (creatingNoteRef.current) return;
    creatingNoteRef.current = true;
    setCreatingNote(true);
    try {
      const id = await createNote({});
      onNavigate();
      navigate(`/notes/${id}`);
    } finally {
      creatingNoteRef.current = false;
      setCreatingNote(false);
    }
  };

  const handleDeleteNote = (id: Id<"notes">) => {
    setConfirmDeleteNoteId(null);
    if (location.pathname === `/notes/${id}`) {
      const next = notes?.find((n) => n._id !== id && !isOptimisticId(n._id));
      navigate(next ? `/notes/${next._id}` : "/");
    }
    void removeNote({ id });
  };

  const handleDeleteTag = (id: Id<"tags">) => {
    setConfirmDeleteTagId(null);
    if (location.pathname === `/tags/${id}`) {
      navigate("/");
    }
    void removeTag({ id });
  };

  return (
    <>
      <div className="flex items-center justify-between px-1 md:hidden">
        <span className="font-semibold">FM Notes</span>
        <button
          type="button"
          aria-label="Cerrar menú"
          onClick={onNavigate}
          className="rounded-lg p-1.5 text-ink-muted transition hover:bg-surface hover:text-ink"
        >
          <X className="size-4" />
        </button>
      </div>

      <Button variant="secondary" disabled={creatingNote} onClick={newNote}>
        <Plus className="size-4" /> Nueva nota
      </Button>

      <div className="space-y-0.5">
        <Item to="/" end icon={<Home className="size-4" />} onClick={onNavigate}>
          Inicio
        </Item>
        <button
          type="button"
          onClick={onOpenSearch}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-ink transition hover:bg-surface"
        >
          <Search className="size-4 shrink-0" />
          <span className="flex-1 truncate">Buscar</span>
          <kbd className="hidden rounded border border-border bg-surface px-1.5 py-0.5 font-sans text-[10px] font-medium text-ink-muted md:inline-block">
            Ctrl K
          </kbd>
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto [scrollbar-gutter:stable]">
        <Section
          title="Notas"
          action={
            <select
              aria-label="Agrupar notas por"
              value={groupBy}
              onChange={(e) => {
                const value = e.target.value;
                if (isNoteGroupBy(value)) setGroupBy(value);
              }}
              className="rounded-md border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium text-ink-muted outline-none transition hover:text-ink focus:ring-1 focus:ring-accent/50"
            >
              {GROUP_BY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          }
        >
          {groupedNotes.map((group) => (
            <div key={group.id} className="space-y-0.5 pt-1 first:pt-0">
              <p className="px-2 pt-1 pb-0.5 text-[10px] font-medium uppercase tracking-wider text-ink-muted/80">
                {group.label}
              </p>
              {group.notes.map((n) => {
                const confirming = confirmDeleteNoteId === n._id;
                const optimistic = isOptimisticId(n._id);
                const state = getNoteState(n);
                const isDone = state === "done";

                return (
                  <div key={n._id} className="group relative flex items-start">
                    <NavLink
                      to={`/notes/${n._id}`}
                      onClick={() => {
                        setConfirmDeleteNoteId(null);
                        onNavigate();
                      }}
                      className={({ isActive }) =>
                        cn(
                          "flex min-w-0 flex-1 flex-col gap-1 rounded-lg px-2.5 py-2 pr-8 text-sm transition hover:bg-surface",
                          isActive && "bg-surface shadow-2xs ring-1 ring-border/60",
                          confirming && "pr-14",
                        )
                      }
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText className="size-4 shrink-0 text-ink-muted" />
                        <span className="min-w-0 flex-1 truncate font-medium text-ink">
                          {n.title || "Sin título"}
                        </span>
                      </div>
                      <div className="flex min-w-0 items-center gap-1.5 pl-6 text-[11px] text-ink-muted">
                        <span
                          className={cn(
                            "inline-flex shrink-0 items-center gap-1 font-medium",
                            isDone
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-amber-600 dark:text-amber-400",
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className={cn(
                              "size-1.5 rounded-full",
                              isDone ? "bg-emerald-500" : "bg-amber-500",
                            )}
                          />
                          {isDone ? "Finalizada" : "Pendiente"}
                        </span>
                        <span aria-hidden="true" className="shrink-0">
                          ·
                        </span>
                        <span
                          className="min-w-0 truncate"
                          title={formatRelativeTime(n._creationTime)}
                        >
                          {formatRelativeTime(n._creationTime)}
                        </span>
                      </div>
                    </NavLink>
                    {!optimistic &&
                      (confirming ? (
                        <div className="absolute top-1.5 right-1 flex items-center gap-0.5 rounded-md bg-surface px-1 py-0.5 shadow-xs ring-1 ring-border">
                          <button
                            type="button"
                            aria-label="Confirmar eliminación"
                            title="Confirmar eliminación"
                            onClick={() => handleDeleteNote(n._id)}
                            className="rounded p-1 text-red-500 transition hover:bg-red-500/10"
                          >
                            <Check className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Cancelar"
                            title="Cancelar"
                            onClick={() => setConfirmDeleteNoteId(null)}
                            className="rounded p-1 text-ink-muted transition hover:bg-surface-muted"
                          >
                            <X className="size-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Eliminar nota ${n.title || "Sin título"}`}
                          title="Eliminar nota"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setConfirmDeleteNoteId(n._id);
                          }}
                          className="absolute top-1.5 right-1 rounded p-1 text-ink-muted transition hover:bg-surface-muted hover:text-red-500 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      ))}
                  </div>
                );
              })}
            </div>
          ))}
        </Section>

        {notes && (
          <Section
            title="Etiquetas"
            action={
              <button
                type="button"
                aria-label="Nueva etiqueta"
                title="Nueva etiqueta"
                onClick={() => setTagDialogState({ open: true, tag: null })}
                className="rounded-md p-1 text-ink-muted transition hover:bg-surface hover:text-ink"
              >
                <Plus className="size-3.5" />
              </button>
            }
          >
            {tags.length === 0 ? (
              <p className="px-2 py-1 text-xs text-ink-muted">Sin etiquetas todavía.</p>
            ) : (
              tags.map((t) => {
                const confirming = confirmDeleteTagId === t._id;
                const optimistic = isOptimisticId(t._id);
                return (
                  <div key={t._id} className="group relative flex items-center">
                    <NavLink
                      to={`/tags/${t._id}`}
                      onClick={() => {
                        setConfirmDeleteTagId(null);
                        onNavigate();
                      }}
                      className={({ isActive }) =>
                        cn(
                          "flex min-w-0 flex-1 items-center gap-2 truncate rounded-lg px-2 py-1.5 pr-14 text-sm hover:bg-surface",
                          isActive && "bg-surface font-medium",
                        )
                      }
                    >
                      <Hash className="size-4 shrink-0" style={{ color: t.color }} />
                      <span className="truncate">{t.name}</span>
                    </NavLink>
                    {!optimistic &&
                      (confirming ? (
                        <div className="absolute right-1 flex items-center gap-0.5 rounded-md bg-surface px-1 py-0.5 shadow-xs ring-1 ring-border">
                          <button
                            type="button"
                            aria-label={`Confirmar eliminación de etiqueta ${t.name}`}
                            title="Confirmar eliminación"
                            onClick={() => handleDeleteTag(t._id)}
                            className="rounded p-1 text-red-500 transition hover:bg-red-500/10"
                          >
                            <Check className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Cancelar"
                            title="Cancelar"
                            onClick={() => setConfirmDeleteTagId(null)}
                            className="rounded p-1 text-ink-muted transition hover:bg-surface-muted"
                          >
                            <X className="size-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="absolute right-1 flex items-center gap-0.5 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                          <button
                            type="button"
                            aria-label={`Editar etiqueta ${t.name}`}
                            title="Editar etiqueta"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setTagDialogState({ open: true, tag: t });
                            }}
                            className="rounded p-1 text-ink-muted transition hover:bg-surface-muted hover:text-ink"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Eliminar etiqueta ${t.name}`}
                            title="Eliminar etiqueta"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setConfirmDeleteTagId(t._id);
                            }}
                            className="rounded p-1 text-ink-muted transition hover:bg-surface-muted hover:text-red-500"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      ))}
                  </div>
                );
              })
            )}
          </Section>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border pt-3">
        <div className="min-w-0 flex-1">
          <VersionStatus />
        </div>
        <ThemeSwitcherButton />
      </div>

      <TagDialog
        open={tagDialogState.open}
        tag={tagDialogState.tag}
        existingTags={tags}
        onClose={() => setTagDialogState({ open: false, tag: null })}
      />
    </>
  );
}

const THEME_META: Record<
  ThemePreference,
  { label: string; icon: typeof Sun; next: ThemePreference }
> = {
  light: { label: "Claro", icon: Sun, next: "dark" },
  dark: { label: "Oscuro", icon: Moon, next: "system" },
  system: { label: "Sistema", icon: Monitor, next: "light" },
};

function ThemeSwitcherButton() {
  const { preference, setPreference } = useTheme();
  const current = THEME_META[preference];
  const next = THEME_META[current.next];
  const Icon = current.icon;

  return (
    <button
      type="button"
      aria-label={`Tema actual: ${current.label}. Cambiar a ${next.label}`}
      title={`Tema: ${current.label} (cambiar a ${next.label})`}
      onClick={() => setPreference(current.next)}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-2 py-1.5 text-xs font-medium text-ink-muted transition hover:bg-surface-elevated hover:text-ink"
    >
      <Icon className="size-3.5 shrink-0" />
      <span>{current.label}</span>
    </button>
  );
}

function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between gap-2 px-2 pb-0.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{title}</p>
        {action}
      </div>
      {children}
    </div>
  );
}

interface ItemProps {
  to: string;
  end?: boolean;
  icon: ReactNode;
  children: ReactNode;
  onClick: () => void;
}

function Item({ to, end, icon, children, onClick }: ItemProps) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      className={({ isActive }) =>
        cn(
          "flex items-center gap-2 truncate rounded-lg px-2 py-1.5 text-sm hover:bg-surface",
          isActive && "bg-surface font-medium",
        )
      }
    >
      {icon}
      <span className="truncate">{children}</span>
    </NavLink>
  );
}
