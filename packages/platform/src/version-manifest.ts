// Lo importa también vite.config.ts de apps/web, que Node carga sin empaquetar:
// este módulo no puede tener imports relativos.
import { z } from "zod/mini";

/** Archivo que cada build web publica junto a `index.html` con su id de build. */
export const VERSION_MANIFEST_FILE = "version.json";

export const versionManifestSchema = z.object({ buildId: z.string().check(z.minLength(1)) });

export type VersionManifest = z.infer<typeof versionManifestSchema>;
