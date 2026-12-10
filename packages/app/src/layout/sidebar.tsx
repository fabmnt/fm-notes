import { api, type Id } from "@fm-notes/backend";
import { Button, cn } from "@fm-notes/ui";
import { useQuery } from "convex/react";
import {
  Archive,
  Check,
  CheckSquare,
  FileText,
  Hash,
  Home,
  Monitor,
  Moon,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router";
import { isOptimisticId, useCreateNote, useRemoveNote } from "../data/mutations";
import { VersionStatus } from "../features/updates/version-status";
import { type ThemePreference, useTheme } from "../providers/theme";
import { ViewErrorBoundary } from "./view-error-boundary";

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
      <ViewErrorBoundary key={location.key} onClose={isOpen ? onNavigate : undefined}>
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
  const [confirmDeleteId, setConfirmDeleteId] = useState<Id<"notes"> | null>(null);

  const newNote = async () => {
    const id = await createNote({});
    onNavigate();
    navigate(`/notes/${id}`);
  };

  const handleDeleteNote = (id: Id<"notes">) => {
    setConfirmDeleteId(null);
    if (location.pathname === `/notes/${id}`) {
      const next = notes?.find((n) => n._id !== id && !isOptimisticId(n._id));
      navigate(next ? `/notes/${next._id}` : "/");
    }
    void removeNote({ id });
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

      <Button variant="secondary" onClick={newNote}>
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
        <Item to="/tasks" end icon={<CheckSquare className="size-4" />} onClick={onNavigate}>
          Pendientes
        </Item>
        <Item to="/archived" icon={<Archive className="size-4" />} onClick={onNavigate}>
          Archivados
        </Item>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto [scrollbar-gutter:stable]">
        <Section title="Notas">
          {notes?.map((n) => {
            const confirming = confirmDeleteId === n._id;
            const optimistic = isOptimisticId(n._id);
            return (
              <div key={n._id} className="group relative flex items-center">
                <NavLink
                  to={`/notes/${n._id}`}
                  onClick={() => {
                    setConfirmDeleteId(null);
                    onNavigate();
                  }}
                  className={({ isActive }) =>
                    cn(
                      "flex min-w-0 flex-1 items-center gap-2 truncate rounded-lg px-2 py-1.5 pr-8 text-sm hover:bg-surface",
                      isActive && "bg-surface font-medium",
                      confirming && "pr-14",
                    )
                  }
                >
                  <FileText className="size-4 shrink-0" />
                  <span className="truncate">{n.title || "Sin título"}</span>
                </NavLink>
                {!optimistic &&
                  (confirming ? (
                    <div className="absolute right-1 flex items-center gap-0.5 rounded-md bg-surface px-1 py-0.5 shadow-xs ring-1 ring-border">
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
                        onClick={() => setConfirmDeleteId(null)}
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
                        setConfirmDeleteId(n._id);
                      }}
                      className="absolute right-1 rounded p-1 text-ink-muted transition hover:bg-surface-muted hover:text-red-500 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  ))}
              </div>
            );
          })}
        </Section>

        {notes && (
          <Section title="Etiquetas">
            {tags.map((t) => (
              <Item
                key={t._id}
                to={`/tags/${t._id}`}
                onClick={onNavigate}
                icon={<Hash className="size-4 shrink-0" style={{ color: t.color }} />}
              >
                {t.name}
              </Item>
            ))}
          </Section>
        )}
      </div>

      <div className="shrink-0 space-y-3 border-t border-border pt-3">
        <ThemeSwitcher />
        <VersionStatus />
      </div>
    </>
  );
}

const THEME_OPTIONS: readonly {
  value: ThemePreference;
  label: string;
  icon: typeof Sun;
}[] = [
  { value: "light", label: "Claro", icon: Sun },
  { value: "dark", label: "Oscuro", icon: Moon },
  { value: "system", label: "Sistema", icon: Monitor },
];

function ThemeSwitcher() {
  const { preference, setPreference } = useTheme();
  return (
    <fieldset
      aria-label="Tema de apariencia"
      className="grid grid-cols-3 gap-0.5 rounded-lg border border-border bg-surface p-0.5"
    >
      {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
        const active = preference === value;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={active}
            title={`Tema: ${label}`}
            onClick={() => setPreference(value)}
            className={cn(
              "inline-flex items-center justify-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition",
              active
                ? "bg-surface-muted text-ink shadow-2xs dark:bg-surface-elevated"
                : "text-ink-muted hover:text-ink",
            )}
          >
            <Icon className="size-3.5 shrink-0" />
            <span>{label}</span>
          </button>
        );
      })}
    </fieldset>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-0.5">
      <p className="px-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">{title}</p>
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
