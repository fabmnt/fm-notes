import { describe, expect, it } from "vitest";
import { deriveStatus, isPending, orderBetween, searchableText, toggleIn } from "./organize";
import { emptyPayload, payloadFromRichText, payloadFromText } from "./payloads";

describe("organize", () => {
  it("pasa de inbox a organized al tener etiqueta o idea", () => {
    expect(deriveStatus({ status: "inbox", tagIds: [], ideaIds: [] })).toBe("inbox");
    expect(deriveStatus({ status: "inbox", tagIds: ["t"], ideaIds: [] })).toBe("organized");
    expect(deriveStatus({ status: "organized", tagIds: [], ideaIds: ["i"] })).toBe("organized");
    expect(deriveStatus({ status: "archived", tagIds: ["t"], ideaIds: [] })).toBe("archived");
  });

  it("cualquier elemento puede ser tarea pendiente", () => {
    const payload = emptyPayload.text("hola");
    expect(isPending({ status: "inbox", action: { done: false, dueAt: null }, payload })).toBe(
      true,
    );
    expect(isPending({ status: "inbox", action: { done: true, dueAt: null }, payload })).toBe(
      false,
    );
    expect(isPending({ status: "archived", action: { done: false, dueAt: null }, payload })).toBe(
      false,
    );
  });

  it("un to-do con ítems abiertos está pendiente", () => {
    const payload = { kind: "todo" as const, items: [{ id: "1", text: "x", done: false }] };
    expect(isPending({ status: "inbox", action: null, payload })).toBe(true);
  });

  it("detecta URLs al capturar texto", () => {
    expect(payloadFromText("https://convex.dev").kind).toBe("link");
    expect(payloadFromText("una idea").kind).toBe("text");
  });

  it("conserva el documento TipTap al capturar texto enriquecido y detecta URLs", () => {
    const doc = { type: "doc", content: [{ type: "paragraph" }] };
    expect(payloadFromRichText(doc, "https://convex.dev").kind).toBe("link");
    const rich = payloadFromRichText(doc, "  hola mundo  ");
    expect(rich).toEqual({ kind: "text", doc, plain: "hola mundo" });
  });

  it("toggleIn alterna sin duplicar", () => {
    expect(toggleIn(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleIn(["a", "b"], "a")).toEqual(["b"]);
  });

  it("orderBetween inserta entre posiciones", () => {
    expect(orderBetween(1, 2)).toBe(1.5);
    expect(orderBetween(undefined, 1)).toBe(0);
    expect(orderBetween(3)).toBe(4);
  });

  it("searchableText indexa tablas", () => {
    const t = emptyPayload.table();
    expect(searchableText(t)).toContain("Columna 1");
  });
});
