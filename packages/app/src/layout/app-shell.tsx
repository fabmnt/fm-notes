import { Button } from "@fm-notes/ui";
import { Menu } from "lucide-react";
import { useState } from "react";
import { Outlet } from "react-router";
import { Sidebar } from "./sidebar";

export function AppShell() {
  const [isNavOpen, setIsNavOpen] = useState(false);
  const closeNav = () => setIsNavOpen(false);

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
        <header className="flex items-center gap-2 border-b border-border px-2 py-2 md:hidden">
          <Button aria-label="Abrir menú" onClick={() => setIsNavOpen(true)}>
            <Menu className="size-5" />
          </Button>
          <span className="font-semibold">FM Notes</span>
        </header>
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
