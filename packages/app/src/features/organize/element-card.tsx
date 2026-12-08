import type { Doc, ElementView } from "@fm-notes/backend";
import { getElementDefinition } from "@fm-notes/elements";
import { Card, Chip, cn } from "@fm-notes/ui";
import { Archive, Circle, CircleCheck, Hash, Lightbulb, Trash2 } from "lucide-react";
import { type ComponentType, type ReactNode, useEffect, useRef, useState } from "react";
import { useElementActions } from "./use-element-actions";

interface Props {
  element: ElementView;
  tags: Doc<"tags">[];
  ideas: Doc<"ideas">[];
  variant?: "card" | "note";
}

type AnyView = ComponentType<{
  element: ElementView;
  payload: ElementView["payload"];
  onChange: (p: ElementView["payload"]) => void;
}>;

/** Elemento reutilizable: vista limpia con card en hover dentro de notas, o tarjeta en listas globales. */
export function ElementCard({ element, tags, ideas, variant = "card" }: Props) {
  const def = getElementDefinition(element.payload.kind);
  const actions = useElementActions(element);
  const [tagDraft, setTagDraft] = useState("");
  const [showTagInput, setShowTagInput] = useState(false);
  const tagInputRef = useRef<HTMLInputElement>(null);
  const View = def.View as unknown as AnyView;

  const elTags = tags.filter((t) => element.tagIds.includes(t._id));
  const elIdeas = ideas.filter((i) => element.ideaIds.includes(i._id));

  useEffect(() => {
    if (showTagInput) tagInputRef.current?.focus();
  }, [showTagInput]);

  const submitTag = () => {
    const v = tagDraft.trim();
    if (!v) return;
    // "!titulo" crea una idea y la asigna; cualquier otro texto es una etiqueta.
    if (v.startsWith("!")) actions.addToNewIdea(v.slice(1));
    else actions.addTagByName(v);
    setTagDraft("");
    setShowTagInput(false);
  };

  if (variant === "note") {
    const hasMeta = Boolean(element.action) || elIdeas.length > 0 || elTags.length > 0;
    return (
      <article className="group/card relative w-full rounded-card border border-transparent bg-transparent px-2 py-3 transition hover:border-border hover:bg-surface-muted/60 hover:shadow-xs md:px-4">
        {/* Barra flotante de acciones: visible al pasar el ratón (o en pantallas táctiles). */}
        <div className="absolute top-2 right-3 z-10 flex items-center gap-0.5 rounded-lg border border-border/80 bg-surface/95 px-1 py-0.5 text-ink-muted shadow-xs backdrop-blur-xs transition md:pointer-events-none md:opacity-0 md:group-hover/card:pointer-events-auto md:group-hover/card:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100">
          <IconBtn label="Añadir etiqueta o !idea" onClick={() => setShowTagInput((v) => !v)}>
            <Hash className="size-3.5" />
          </IconBtn>
          <IconBtn
            label={element.action ? "Quitar tarea" : "Marcar como tarea"}
            onClick={actions.toggleTask}
            className={element.action ? "text-accent" : undefined}
          >
            <CircleCheck className="size-3.5" />
          </IconBtn>
          <IconBtn label="Archivar" onClick={actions.archive}>
            <Archive className="size-3.5" />
          </IconBtn>
          <IconBtn label="Eliminar" onClick={actions.remove} className="hover:text-red-500">
            <Trash2 className="size-3.5" />
          </IconBtn>
        </div>

        {/* Contenido principal alineado a la columna central al ancho máximo */}
        <div className="mx-auto w-full max-w-3xl">
          <div className="w-full">
            <View element={element} payload={element.payload} onChange={actions.updatePayload} />
          </div>

          {(hasMeta || showTagInput) && (
            <footer className="mt-2 flex flex-wrap items-center gap-1.5">
              {element.action && (
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2 py-0.5 text-xs text-ink-muted transition hover:text-ink"
                  onClick={() => actions.completeTask(!element.action?.done)}
                >
                  {element.action.done ? (
                    <CircleCheck className="size-3 text-emerald-500" />
                  ) : (
                    <Circle className="size-3 text-amber-500" />
                  )}
                  {element.action.done ? "Hecha" : "Pendiente"}
                </button>
              )}
              {elIdeas.map((i) => (
                <Chip
                  key={i._id}
                  color={i.color}
                  className="cursor-pointer"
                  onClick={() => actions.toggleIdea(i._id)}
                >
                  <Lightbulb className="size-3" /> {i.title}
                </Chip>
              ))}
              {elTags.map((t) => (
                <Chip
                  key={t._id}
                  color={t.color}
                  className="cursor-pointer"
                  onClick={() => actions.toggleTag(t._id)}
                >
                  #{t.name}
                </Chip>
              ))}
              {showTagInput && (
                <form
                  className="flex items-center gap-1 rounded-full border border-border bg-surface px-2 py-0.5 text-xs text-ink-muted"
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitTag();
                  }}
                >
                  <Hash className="size-3" />
                  <input
                    ref={tagInputRef}
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    onBlur={() => {
                      if (!tagDraft.trim()) setShowTagInput(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        setTagDraft("");
                        setShowTagInput(false);
                      }
                    }}
                    placeholder="etiqueta o !idea"
                    className="w-28 bg-transparent text-ink outline-none"
                  />
                </form>
              )}
            </footer>
          )}
        </div>
      </article>
    );
  }

  return (
    <Card className={cn("group space-y-3", element.status === "inbox" && "border-dashed")}>
      <header className="flex items-center gap-2 text-xs text-ink-muted">
        <def.icon className="size-3.5" />
        <span>{def.label}</span>
        {element.action && (
          <button
            type="button"
            className="flex items-center gap-1"
            onClick={() => actions.completeTask(!element.action?.done)}
          >
            {element.action.done ? (
              <CircleCheck className="size-3.5 text-emerald-500" />
            ) : (
              <Circle className="size-3.5 text-amber-500" />
            )}
            {element.action.done ? "Hecha" : "Pendiente"}
          </button>
        )}
        {/* Touch screens have no hover, so the actions stay visible below `md`. */}
        <div className="ml-auto flex gap-1 transition md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
          <IconBtn label="Marcar como tarea" onClick={actions.toggleTask}>
            <CircleCheck className="size-4" />
          </IconBtn>
          <IconBtn label="Archivar" onClick={actions.archive}>
            <Archive className="size-4" />
          </IconBtn>
          <IconBtn label="Eliminar" onClick={actions.remove}>
            <Trash2 className="size-4" />
          </IconBtn>
        </div>
      </header>

      <View element={element} payload={element.payload} onChange={actions.updatePayload} />

      <footer className="flex flex-wrap items-center gap-1.5">
        {elIdeas.map((i) => (
          <Chip key={i._id} color={i.color} onClick={() => actions.toggleIdea(i._id)}>
            <Lightbulb className="size-3" /> {i.title}
          </Chip>
        ))}
        {elTags.map((t) => (
          <Chip key={t._id} color={t.color} onClick={() => actions.toggleTag(t._id)}>
            #{t.name}
          </Chip>
        ))}
        <form
          className="flex items-center gap-1 text-xs text-ink-muted"
          onSubmit={(e) => {
            e.preventDefault();
            submitTag();
          }}
        >
          <Hash className="size-3" />
          <input
            value={tagDraft}
            onChange={(e) => setTagDraft(e.target.value)}
            placeholder="etiqueta o !idea"
            className="w-28 bg-transparent outline-none"
          />
        </form>
      </footer>
    </Card>
  );
}

function IconBtn({
  label,
  onClick,
  className,
  children,
}: {
  label: string;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn("rounded p-1 transition hover:bg-surface-muted", className)}
    >
      {children}
    </button>
  );
}
