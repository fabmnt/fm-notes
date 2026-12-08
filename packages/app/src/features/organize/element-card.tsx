import type { Doc, ElementView } from "@fm-notes/backend";
import { getElementDefinition } from "@fm-notes/elements";
import { Card, Chip, cn } from "@fm-notes/ui";
import { Archive, Circle, CircleCheck, Hash, Lightbulb, Trash2 } from "lucide-react";
import { type ComponentType, type ReactNode, useState } from "react";
import { useElementActions } from "./use-element-actions";

interface Props {
  element: ElementView;
  tags: Doc<"tags">[];
  ideas: Doc<"ideas">[];
}

type AnyView = ComponentType<{
  element: ElementView;
  payload: ElementView["payload"];
  onChange: (p: ElementView["payload"]) => void;
}>;

/** Tarjeta común a todos los tipos: cabecera, vista del tipo y barra de organización. */
export function ElementCard({ element, tags, ideas }: Props) {
  const def = getElementDefinition(element.payload.kind);
  const actions = useElementActions(element);
  const [tagDraft, setTagDraft] = useState("");
  const View = def.View as unknown as AnyView;

  const elTags = tags.filter((t) => element.tagIds.includes(t._id));
  const elIdeas = ideas.filter((i) => element.ideaIds.includes(i._id));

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
            const v = tagDraft.trim();
            if (!v) return;
            // "!titulo" crea una idea y la asigna; cualquier otro texto es una etiqueta.
            if (v.startsWith("!")) actions.addToNewIdea(v.slice(1));
            else actions.addTagByName(v);
            setTagDraft("");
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
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="rounded p-1 hover:bg-surface-muted"
    >
      {children}
    </button>
  );
}
