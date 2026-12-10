# FM Notes

Notas rápidas donde cada nota es un **inbox de elementos** (texto, multimedia, dibujos, enlaces, tareas, tablas y audio) que luego se organizan en **etiquetas** y **pendientes**. Un único núcleo web que corre en el navegador y en escritorio (Electron), con datos en **Convex**: cualquier cambio en un cliente aparece al instante en los demás.

## Requisitos

- Node 22+ y pnpm 12 (`corepack enable`)

## Primeros pasos

```bash
pnpm install
pnpm dev:backend    # primera vez: crea/enlaza el despliegue de Convex y escribe packages/backend/.env.local
pnpm dev            # backend + web (http://localhost:5173)
pnpm dev:all        # backend + web + escritorio, contra el mismo despliegue
```

La primera vez que arrancas el escritorio se descarga el binario de Electron (Electron 45 ya no lo hace en `pnpm install`). La web usa el puerto 5173 y el renderer de escritorio el 5174.

El escritorio necesita una sesión gráfica. Desde una terminal remota (SSH) no hay pantalla: `pnpm dev:all` avisa, no arranca Electron y deja corriendo el backend y la web. Para ver la web desde otro equipo, reenvía los puertos 5173 y 3210 (por ejemplo `ssh -N -L 5173:localhost:5173 -L 3210:localhost:3210 <host>`); la página se conecta directamente a Convex en el 3210.

Sin cuenta de Convex puedes usar un despliegue local: `CONVEX_AGENT_MODE=anonymous pnpm dev:backend`.

| Script                                   | Qué hace                                                                |
| ---------------------------------------- | ----------------------------------------------------------------------- |
| `pnpm build`                             | Compila web y escritorio (Turborepo, con caché)                         |
| `pnpm typecheck`                         | TypeScript estricto en todos los paquetes (incluye funciones de Convex) |
| `pnpm test`                              | Vitest                                                                  |
| `pnpm lint` / `pnpm format`              | Biome                                                                   |
| `pnpm --filter @fm-notes/backend deploy` | Despliega las funciones de Convex a producción                          |
| `pnpm --filter @fm-notes/desktop dist`   | Instaladores de escritorio (electron-builder)                           |

La URL de Convex se lee de `packages/backend/.env.local` (`CONVEX_URL`) en tiempo de build; para producción pasa `VITE_CONVEX_URL` con la URL del despliegue de producción.

Antes de publicar un cliente que use funciones nuevas, despliega primero el backend con
`pnpm --filter @fm-notes/backend deploy`. La publicación de escritorio comprueba que todas las
funciones usadas por el cliente existen en el backend de producción y que su URL coincide con
`VITE_CONVEX_URL`. Requiere el secreto de Actions `CONVEX_DEPLOY_KEY` del despliegue de producción;
la comprobación solo lee metadatos y no despliega ni modifica datos. También se puede ejecutar
localmente con `VITE_CONVEX_URL=<url-de-producción> node scripts/check-backend.mjs` usando la sesión
de Convex existente.

## Estructura

```
apps/
  web/        Vite SPA: monta @fm-notes/app con la plataforma web
  desktop/    Electron (electron-vite): main · preload · renderer
  mobile/     Capacitor Android (Play Store): monta @fm-notes/app con OTA
packages/
  backend/    Convex: schema.ts, consultas, mutaciones, acción de previsualización de enlaces
  core/       Validadores del contenido de elementos (convex/values) y reglas puras
  platform/   Lo que cambia entre navegador, Electron y Android (enlaces, embebidos, actualizaciones)
  elements/   Registro de tipos de elemento: un archivo por tipo en src/kinds
  app/        Núcleo de la UI: features, rutas, mutaciones optimistas
  ui/         Sistema de diseño (Tailwind v4) y primitivos
  tsconfig/   Presets de TypeScript compartidos
```

Para desarrollo y publicación de la app Android en Google Play Store, consulta [docs/android-play-store.md](docs/android-play-store.md).

Reglas de dependencia: `core` no depende de ningún paquete interno; `backend` usa `core` para validar y derivar campos; `elements` no conoce Convex (recibe `ElementLike`); `app` habla con Convex mediante `api` de `@fm-notes/backend`; las `apps/*` solo ensamblan.

### Añadir un tipo de elemento

1. Validador del payload en `packages/core/src/models/element.ts` y añadirlo a `elementPayload`.
2. Vista/editor en `packages/elements/src/kinds/<tipo>.tsx`.
3. Registrarlo en `packages/elements/src/registry.ts` (TypeScript exige que esté).

## Estado actual

- **Sin autenticación**: cualquiera con la URL del despliegue puede leer y escribir. Válido para desarrollo; añadir Convex Auth antes de publicar.
- **Sin modo offline persistente**: Convex reintenta las mutaciones mientras la pestaña sigue abierta, pero no guarda cambios si la app se cierra sin conexión.
