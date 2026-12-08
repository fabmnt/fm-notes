import { cn } from "@fm-notes/ui";
import { CheckSquare, Menu, PlusCircle, Search } from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router";
import { useCreateNote } from "../data/mutations";
import { UpdateNotice } from "../features/updates/update-notice";
import { Sidebar } from "./sidebar";

export function AppShell() {
  const [isNavOpen, setIsNavOpen] = useState(false);
  const navigate = useNavigate();
  const createNote = useCreateNote();
  const closeNav = () => setIsNavOpen(false);

  const newNote = async () => {
    const id = await createNote({});
    closeNav();
    navigate(`/notes/${id}`);
  };

  return (
    <div className="flex h-full">
      <Sidebar isOpen={isNavOpen} onNavigate={closeNav} />
      {isNavOpen && (
        <button
          type="button"
          aria-label="Cerrar menú"
          className="fixed inset-0 z-30 bg-black/30 md:hidden"
          onClick={closeNav}
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="min-h-0 flex-1 overflow-y-auto">
          <Outlet />
        </main>
        <UpdateNotice />
        <nav
          aria-label="Navegación principal"
          className="flex shrink-0 items-center justify-around border-t border-border bg-surface/95 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] backdrop-blur-xs md:hidden"
        >
          <button
            type="button"
            onClick={() => setIsNavOpen((v) => !v)}
            aria-expanded={isNavOpen}
            aria-label="Abrir menú"
            className={cn(
              "flex flex-1 flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] font-medium transition",
              isNavOpen ? "text-accent" : "text-ink-muted hover:text-ink",
            )}
          >
            <Menu className="size-5" />
            <span>Menú</span>
          </button>

          <NavLink
            to="/search"
            onClick={closeNav}
            className={({ isActive }) =>
              cn(
                "flex flex-1 flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] font-medium transition",
                isActive && !isNavOpen ? "text-accent" : "text-ink-muted hover:text-ink",
              )
            }
          >
            <Search className="size-5" />
            <span>Buscar</span>
          </NavLink>

          <NavLink
            to="/tasks"
            onClick={closeNav}
            className={({ isActive }) =>
              cn(
                "flex flex-1 flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] font-medium transition",
                isActive && !isNavOpen ? "text-accent" : "text-ink-muted hover:text-ink",
              )
            }
          >
            <CheckSquare className="size-5" />
            <span>Pendientes</span>
          </NavLink>

          <button
            type="button"
            onClick={newNote}
            aria-label="Nueva nota"
            className="flex flex-1 flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] font-medium text-accent transition hover:opacity-80"
          >
            <PlusCircle className="size-5" />
            <span>Nueva</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
