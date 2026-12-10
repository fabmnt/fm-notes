// Lo importan también scripts de empaquetado OTA en Node sin empaquetar:
// este módulo no puede tener imports relativos.
import { z } from "zod/mini";

/** Archivo publicado en GitHub Releases que describe el último bundle OTA de Android. */
export const MOBILE_UPDATE_MANIFEST_FILE = "android-latest.json";

const SEMVER_PATTERN = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;
const SHA256_PATTERN = /^[0-9a-f]{64}$/i;
const NUMERIC_ID_PATTERN = /^\d+$/;

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export const mobileUpdateManifestSchema = z.object({
  version: z.string().check(z.regex(SEMVER_PATTERN)),
  url: z.string().check(z.refine(isHttpsUrl, "La URL del bundle OTA debe usar HTTPS")),
  checksum: z.string().check(z.regex(SHA256_PATTERN)),
  minNativeVersion: z.string().check(z.regex(SEMVER_PATTERN)),
});

export type MobileUpdateManifest = z.infer<typeof mobileUpdateManifestSchema>;

/** Normaliza etiquetas con prefijo `v` (p. ej. `v0.3.0` -> `0.3.0`). */
export function normalizeSemver(version: string): string {
  return version.trim().replace(/^v/, "");
}

function comparePrerelease(a: string | undefined, b: string | undefined): -1 | 0 | 1 {
  if (!a && !b) return 0;
  // SemVer 2.0: una versión estable tiene mayor precedencia que cualquier prerelease.
  if (!a) return 1;
  if (!b) return -1;

  const partsA = a.split(".");
  const partsB = b.split(".");
  const len = Math.max(partsA.length, partsB.length);

  for (let i = 0; i < len; i += 1) {
    const idA = partsA[i];
    const idB = partsB[i];
    if (idA === undefined) return -1;
    if (idB === undefined) return 1;
    if (idA === idB) continue;

    const numA = NUMERIC_ID_PATTERN.test(idA);
    const numB = NUMERIC_ID_PATTERN.test(idB);
    if (numA && numB) return Number(idA) < Number(idB) ? -1 : 1;
    if (numA !== numB) return numA ? -1 : 1;
    return idA < idB ? -1 : 1;
  }
  return 0;
}

/**
 * Compara dos versiones SemVer 2.0 (`major.minor.patch` y prereleases opcionales).
 * Devuelve `-1` si `a < b`, `0` si son iguales, `1` si `a > b`, o `null` si alguna es inválida.
 */
export function compareSemver(a: string, b: string): -1 | 0 | 1 | null {
  const matchA = SEMVER_PATTERN.exec(a.trim());
  const matchB = SEMVER_PATTERN.exec(b.trim());
  if (!matchA || !matchB) return null;

  for (let i = 1; i <= 3; i += 1) {
    const partA = Number(matchA[i]);
    const partB = Number(matchB[i]);
    if (partA < partB) return -1;
    if (partA > partB) return 1;
  }
  return comparePrerelease(matchA[4], matchB[4]);
}

/** Comprueba si el binario nativo instalado cumple `minNativeVersion` del bundle OTA. */
export function isNativeVersionCompatible(
  nativeVersion: string,
  minNativeVersion: string,
): boolean {
  const cmp = compareSemver(nativeVersion, minNativeVersion);
  return cmp !== null && cmp >= 0;
}
