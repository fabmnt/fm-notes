import { NotebookPen } from "lucide-react";

export function HomePage() {
  return (
    <div className="grid h-full place-items-center text-center text-ink-muted">
      <div className="space-y-2">
        <NotebookPen className="mx-auto size-10" />
        <p>Crea una nota y empieza a soltar ideas.</p>
      </div>
    </div>
  );
}
