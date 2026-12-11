import { describe, expect, it } from "vitest";
import { normalizeTagName } from "../models/common";
import {
  formatRelativeTime,
  getNoteState,
  getTrashRemainingDays,
  groupNotes,
  isNotePending,
  TRASH_RETENTION_DAYS,
} from "./notes";

const DAY_MS = 24 * 60 * 60 * 1000;

describe("notes domain helpers", () => {
  it("calcula el estado de una nota con pendiente por defecto", () => {
    expect(getNoteState({ archived: false })).toBe("pending");
    expect(getNoteState({ archived: false, done: false })).toBe("pending");
    expect(getNoteState({ archived: false, done: true })).toBe("done");
    expect(getNoteState({ archived: true, done: false })).toBe("archived");
    expect(getNoteState({ archived: true, done: true })).toBe("archived");

    expect(isNotePending({ archived: false })).toBe(true);
    expect(isNotePending({ archived: false, done: true })).toBe(false);
    expect(isNotePending({ archived: true, done: false })).toBe(false);
  });

  it("agrupa por fecha de creación (por defecto)", () => {
    const now = new Date(2026, 11, 10, 15, 0, 0).getTime();
    const notes = [
      { id: "old", title: "Vieja", archived: false, done: false, _creationTime: now - 45 * DAY_MS },
      { id: "today", title: "Hoy", archived: false, done: false, _creationTime: now - 60_000 },
      {
        id: "yesterday",
        title: "Ayer",
        archived: false,
        done: true,
        _creationTime: now - DAY_MS,
      },
      {
        id: "week",
        title: "Semana",
        archived: false,
        done: false,
        _creationTime: now - 4 * DAY_MS,
      },
    ];

    const groups = groupNotes(notes, "created", now);
    expect(groups.map((g) => [g.label, g.notes.map((n) => n.id)])).toEqual([
      ["Hoy", ["today"]],
      ["Ayer", ["yesterday"]],
      ["Últimos 7 días", ["week"]],
      ["Anteriores", ["old"]],
    ]);
  });

  it("agrupa por estado (pendientes primero, luego finalizadas) ordenando por última actualización", () => {
    const now = 1_700_000_000_000;
    const notes = [
      {
        id: "done1",
        title: "Hecha vieja",
        archived: false,
        done: true,
        _creationTime: now + 5000,
        updatedAt: now,
      },
      {
        id: "done2",
        title: "Hecha reciente",
        archived: false,
        done: true,
        _creationTime: now - 5000,
        updatedAt: now + 2000,
      },
      {
        id: "pend1",
        title: "Creada antes, actualizada después",
        archived: false,
        _creationTime: now - 1000,
        updatedAt: now + 3000,
      },
      {
        id: "pend2",
        title: "Creada después, actualizada antes",
        archived: false,
        done: false,
        _creationTime: now + 1000,
        updatedAt: now + 1000,
      },
    ];

    const groups = groupNotes(notes, "status", now);
    expect(groups.map((g) => [g.label, g.notes.map((n) => n.id)])).toEqual([
      ["Pendientes", ["pend1", "pend2"]],
      ["Finalizadas", ["done2", "done1"]],
    ]);
  });

  it("calcula los días restantes en papelera antes del borrado automático", () => {
    const now = 1_700_000_000_000;
    expect(getTrashRemainingDays(now, now)).toBe(TRASH_RETENTION_DAYS);
    expect(getTrashRemainingDays(now - 5 * DAY_MS, now)).toBe(25);
    expect(getTrashRemainingDays(now - 29 * DAY_MS - 1000, now)).toBe(1);
    expect(getTrashRemainingDays(now - 30 * DAY_MS, now)).toBe(0);
    expect(getTrashRemainingDays(now - 40 * DAY_MS, now)).toBe(0);
  });

  it("agrupa alfabéticamente normalizando tildes y vacíos", () => {
    const now = 1_700_000_000_000;
    const notes = [
      { id: "1", title: "Árbol", archived: false, _creationTime: now },
      { id: "2", title: "agenda", archived: false, _creationTime: now + 1 },
      { id: "3", title: "", archived: false, _creationTime: now },
      { id: "4", title: "123 ideas", archived: false, _creationTime: now },
    ];

    const groups = groupNotes(notes, "alpha", now);
    expect(groups.map((g) => [g.label, g.notes.map((n) => n.id)])).toEqual([
      ["#", ["4"]],
      ["A", ["2", "1"]],
      ["S", ["3"]],
    ]);
  });

  it("formatea fechas relativas cortas", () => {
    const now = new Date(2026, 11, 10, 15, 0, 0).getTime();
    expect(formatRelativeTime(now - 20_000, now)).toBe("hace un momento");
    expect(formatRelativeTime(now - 15 * 60_000, now)).toBe("hace 15 min");
    expect(formatRelativeTime(now - 3 * 3600_000, now)).toBe("hace 3 h");
    expect(formatRelativeTime(now - 2 * DAY_MS, now)).toBe("hace 2 d");
  });

  it("normaliza nombres de etiquetas quitando prefijos y espacios", () => {
    expect(normalizeTagName("  ##trabajo  ")).toBe("trabajo");
    expect(normalizeTagName("#  urgente ")).toBe("urgente");
    expect(normalizeTagName("   ")).toBe("");
  });
});
