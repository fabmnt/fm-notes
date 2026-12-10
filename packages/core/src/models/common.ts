import { customAlphabet } from "nanoid";

const nano = customAlphabet("0123456789abcdefghijklmnopqrstuvwxyz", 12);

/** Id local para piezas internas de un payload (ítems de to-do, filas, columnas). */
export const createId = <P extends string>(prefix: P): `${P}_${string}` => `${prefix}_${nano()}`;

export const PALETTE = [
  "#6366f1",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#ec4899",
  "#8b5cf6",
  "#64748b",
] as const;

/** Color estable a partir de un texto (mismo nombre -> mismo color). */
export const pickColor = (seed: string): string => {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length] ?? PALETTE[0];
};

/** Limpia espacios y cualquier prefijo `#` al normalizar el nombre de una etiqueta. */
export const normalizeTagName = (name: string): string => name.trim().replace(/^#+/, "").trim();
