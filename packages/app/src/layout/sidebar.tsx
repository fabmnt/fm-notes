import { api, type Doc, type Id } from "@fm-notes/backend";
import { formatRelativeTime, groupNotes, TRASH_RETENTION_DAYS } from "@fm-notes/core";
import { Button, cn } from "@fm-notes/ui";
import { useQuery } from "convex/react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Hash,
  Monitor,
  Moon,
  NotebookText,
  Pencil,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { type ReactNode, useMemo, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router";
import { ConfirmDialog } from "../components/confirm-dialog";
import { isOptimisticId, useCreateNote, useRemoveNote, useRemoveTag } from "../data/mutations";
import { TagDialog } from "../features/tags/tag-dialog";
import { VersionStatus } from "../features/updates/version-status";
import { type ThemePreference, useTheme } from "../providers/theme";
import { ViewErrorBoundary } from "./view-error-boundary";

const COLLAPSED_SECTIONS_STORAGE_KEY = "fm-notes:sidebar-collapsed";

function readCollapsedSections(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(COLLAPSED_SECTIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const result: Record<string, boolean> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "boolean") result[key] = value;
    }
    return result;
  } catch {
    return {};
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
  const trashedNotes = useQuery(api.notes.trashed);
  const trashedElements = useQuery(api.elements.trashed);
  const createNote = useCreateNote();
  const removeNote = useRemoveNote();
  const removeTag = useRemoveTag();

  const [collapsedSections, setCollapsedSections] =
    useState<Record<string, boolean>>(readCollapsedSections);
  const [creatingNote, setCreatingNote] = useState(false);
  const creatingNoteRef = useRef(false);
  const [notePendingTrash, setNotePendingTrash] = useState<Doc<"notes"> | null>(null);
  const [confirmDeleteTagId, setConfirmDeleteTagId] = useState<Id<"tags"> | null>(null);
  const [tagDialogState, setTagDialogState] = useState<
    { open: false; tag: null } | { open: true; tag: Doc<"tags"> | null }
  >({ open: false, tag: null });

  const groupedNotes = useMemo(() => (notes ? groupNotes(notes, "status") : []), [notes]);
  const trashCount = (trashedNotes?.length ?? 0) + (trashedElements?.length ?? 0);

  const toggleSection = (key: string) => {
    setCollapsedSections((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        window.localStorage.setItem(COLLAPSED_SECTIONS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Modo privado o almacenamiento bloqueado: el estado sigue activo en memoria.
      }
      return next;
    });
  };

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

  const handleConfirmTrashNote = () => {
    if (!notePendingTrash) return;
    const id = notePendingTrash._id;
    setNotePendingTrash(null);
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

  const tagsCollapsed = Boolean(collapsedSections.tags);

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
        <Item to="/" end icon={<NotebookText className="size-4 shrink-0" />} onClick={onNavigate}>
          Notas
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
        {groupedNotes.length > 0 && (
          <div className="space-y-2">
            {groupedNotes.map((group) => {
              const sectionKey = `notes:${group.id}`;
              const isCollapsed = Boolean(collapsedSections[sectionKey]);
              return (
                <div key={group.id} className="space-y-0.5">
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={() => toggleSection(sectionKey)}
                    className="flex w-full items-center gap-1 rounded-md px-2 py-1 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-muted transition hover:bg-surface/60 hover:text-ink"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="size-3.5 shrink-0" />
                    ) : (
                      <ChevronDown className="size-3.5 shrink-0" />
                    )}
                    <span className="flex-1 truncate">{group.label}</span>
                    <span className="text-[10px] font-medium text-ink-muted/80">
                      {group.notes.length}
                    </span>
                  </button>

                  {!isCollapsed &&
                    group.notes.map((n) => {
                      const optimistic = isOptimisticId(n._id);
                      const relativeUpdatedAt = formatRelativeTime(n.updatedAt);

                      return (
                        <div key={n._id} className="group relative flex items-center">
                          <NavLink
                            to={`/notes/${n._id}`}
                            onClick={onNavigate}
                            className={({ isActive }) =>
                              cn(
                                "flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 pr-8 text-sm transition hover:bg-surface md:pr-2.5",
                                isActive && "bg-surface shadow-2xs ring-1 ring-border/60",
                              )
                            }
                          >
                            <span className="min-w-0 flex-1 truncate font-medium text-ink">
                              {n.title || "Sin título"}
                            </span>
                            <span
                              className="shrink-0 text-[11px] text-ink-muted transition-opacity md:group-focus-within:opacity-0 md:group-hover:opacity-0"
                              title={relativeUpdatedAt}
                            >
                              {relativeUpdatedAt}
                            </span>
                          </NavLink>
                          {!optimistic && (
                            <button
                              type="button"
                              aria-label={`Eliminar nota ${n.title || "Sin título"}`}
                              title="Mover a la papelera"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setNotePendingTrash(n);
                              }}
                              className="absolute right-1 rounded p-1 text-ink-muted transition hover:bg-surface-muted hover:text-red-500 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                </div>
              );
            })}
          </div>
        )}

        {notes && (
          <div className="space-y-0.5">
            <div className="flex items-center justify-between gap-1">
              <button
                type="button"
                aria-expanded={!tagsCollapsed}
                onClick={() => toggleSection("tags")}
                className="flex min-w-0 flex-1 items-center gap-1 rounded-md px-2 py-1 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-muted transition hover:bg-surface/60 hover:text-ink"
              >
                {tagsCollapsed ? (
                  <ChevronRight className="size-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="size-3.5 shrink-0" />
                )}
                <span className="truncate">Etiquetas</span>
              </button>
              <button
                type="button"
                aria-label="Nueva etiqueta"
                title="Nueva etiqueta"
                onClick={() => setTagDialogState({ open: true, tag: null })}
                className="rounded-md p-1 text-ink-muted transition hover:bg-surface hover:text-ink"
              >
                <Plus className="size-3.5" />
              </button>
            </div>

            {!tagsCollapsed &&
              (tags.length === 0 ? (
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
              ))}
          </div>
        )}
      </div>

      <div className="shrink-0 space-y-2 border-t border-border pt-2">
        <Item
          to="/trash"
          icon={<Trash2 className="size-4 shrink-0" />}
          badge={trashCount > 0 ? trashCount : undefined}
          onClick={onNavigate}
        >
          Papelera
        </Item>

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="min-w-0 flex-1">
            <VersionStatus />
          </div>
          <ThemeSwitcherButton />
        </div>
      </div>

      <TagDialog
        open={tagDialogState.open}
        tag={tagDialogState.tag}
        existingTags={tags}
        onClose={() => setTagDialogState({ open: false, tag: null })}
      />

      <ConfirmDialog
        open={notePendingTrash !== null}
        title="¿Mover nota a la papelera?"
        description={`La nota "${notePendingTrash?.title || "Sin título"}" se moverá a la papelera y se eliminará automáticamente después de ${TRASH_RETENTION_DAYS} días.`}
        confirmLabel="Mover a la papelera"
        onConfirm={handleConfirmTrashNote}
        onCancel={() => setNotePendingTrash(null)}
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

interface ItemProps {
  to: string;
  end?: boolean;
  icon: ReactNode;
  badge?: number;
  children: ReactNode;
  onClick: () => void;
}

function Item({ to, end, icon, badge, children, onClick }: ItemProps) {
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
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {badge !== undefined && (
        <span className="shrink-0 rounded-full bg-surface-elevated px-1.5 py-0.5 text-[10px] font-medium text-ink-muted ring-1 ring-border">
          {badge}
        </span>
      )}
    </NavLink>
  );
}
