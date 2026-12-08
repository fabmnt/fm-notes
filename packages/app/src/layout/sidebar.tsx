import { api } from "@fm-notes/backend";
import { Button, cn } from "@fm-notes/ui";
import { useMutation, useQuery } from "convex/react";
import { CheckSquare, FileText, Hash, Lightbulb, Plus, Search } from "lucide-react";
import type { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router";

interface SidebarProps {
  /** Only used below the `md` breakpoint, where the sidebar is an overlay drawer. */
  isOpen: boolean;
  onNavigate: () => void;
}

export function Sidebar({ isOpen, onNavigate }: SidebarProps) {
  const navigate = useNavigate();
  const notes = useQuery(api.notes.list) ?? [];
  const ideas = useQuery(api.ideas.list) ?? [];
  const tags = useQuery(api.tags.list) ?? [];
  const createNote = useMutation(api.notes.create);

  const newNote = async () => {
    const id = await createNote({});
    onNavigate();
    navigate(`/notes/${id}`);
  };

  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col gap-4 overflow-y-auto border-r border-border bg-surface-muted p-3 transition-transform",
        "md:static md:translate-x-0",
        isOpen ? "translate-x-0" : "-translate-x-full",
      )}
    >
      <Button variant="primary" onClick={newNote}>
        <Plus className="size-4" /> Nueva nota
      </Button>

      <div className="space-y-0.5">
        <Item to="/search" icon={<Search className="size-4" />} onClick={onNavigate}>
          Buscar
        </Item>
        <Item to="/tasks" icon={<CheckSquare className="size-4" />} onClick={onNavigate}>
          Pendientes
        </Item>
      </div>

      <Section title="Notas">
        {notes.map((n) => (
          <Item
            key={n._id}
            to={`/notes/${n._id}`}
            icon={<FileText className="size-4" />}
            onClick={onNavigate}
          >
            {n.title || "Sin título"}
          </Item>
        ))}
      </Section>

      <Section title="Ideas">
        {ideas.map((i) => (
          <Item
            key={i._id}
            to={`/ideas/${i._id}`}
            onClick={onNavigate}
            icon={<Lightbulb className="size-4" style={{ color: i.color }} />}
          >
            {i.title}
          </Item>
        ))}
      </Section>

      <Section title="Etiquetas">
        {tags.map((t) => (
          <Item
            key={t._id}
            to={`/tags/${t._id}`}
            onClick={onNavigate}
            icon={<Hash className="size-4" style={{ color: t.color }} />}
          >
            {t.name}
          </Item>
        ))}
      </Section>
    </aside>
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
  icon: ReactNode;
  children: ReactNode;
  onClick: () => void;
}

function Item({ to, icon, children, onClick }: ItemProps) {
  return (
    <NavLink
      to={to}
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
