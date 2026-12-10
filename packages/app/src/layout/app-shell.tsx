import { cn } from "@fm-notes/ui";
import { CheckSquare, Home, Menu, PlusCircle, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useMatch, useNavigate } from "react-router";
import { useCreateNote } from "../data/mutations";
import { SearchDialog } from "../features/search/search-dialog";
import { UpdateNotice } from "../features/updates/update-notice";
import { Sidebar } from "./sidebar";
import { ViewErrorBoundary } from "./view-error-boundary";

export function AppShell() {
  const [isNavOpen, setIsNavOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const isNote = useMatch("/notes/:noteId") !== null;
  const createNote = useCreateNote();
  const closeNav = () => setIsNavOpen(false);

  const openSearch = () => {
    closeNav();
    setIsSearchOpen(true);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsNavOpen(false);
        setIsSearchOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const newNote = async () => {
    const id = await createNote({});
    closeNav();
    navigate(`/notes/${id}`);
  };

  return (
    <div className="flex h-full">
      <Sidebar isOpen={isNavOpen} onNavigate={closeNav} onOpenSearch={openSearch} />
      {isNavOpen && (
        <button
          type="button"
          aria-label="Cerrar menú"
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={closeNav}
        />
      )}
      <div className="relative flex min-w-0 flex-1 flex-col">
        <main
          className={cn(
            "min-h-0 flex-1",
            isNote ? "overflow-hidden" : "overflow-y-auto [scrollbar-gutter:stable_both-edges]",
          )}
        >
          <ViewErrorBoundary key={location.key}>
            <Outlet />
          </ViewErrorBoundary>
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
            to="/"
            end
            onClick={closeNav}
            className={({ isActive }) =>
              cn(
                "flex flex-1 flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] font-medium transition",
                isActive && !isNavOpen ? "text-accent" : "text-ink-muted hover:text-ink",
              )
            }
          >
            <Home className="size-5" />
            <span>Inicio</span>
          </NavLink>

          <button
            type="button"
            onClick={openSearch}
            aria-label="Buscar"
            className={cn(
              "flex flex-1 flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] font-medium transition",
              isSearchOpen ? "text-accent" : "text-ink-muted hover:text-ink",
            )}
          >
            <Search className="size-5" />
            <span>Buscar</span>
          </button>

          <NavLink
            to="/tasks"
            end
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
            className="flex flex-1 flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] font-medium text-ink-muted transition hover:text-ink"
          >
            <PlusCircle className="size-5" />
            <span>Nueva</span>
          </button>
        </nav>
      </div>
      <SearchDialog open={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
    </div>
  );
}
