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

| Script                                      | Qué hace                                                                |
| ------------------------------------------- | ----------------------------------------------------------------------- |
| `pnpm build`                                | Compila web y escritorio (Turborepo, con caché)                         |
| `pnpm typecheck`                            | TypeScript estricto en todos los paquetes (incluye funciones de Convex) |
| `pnpm test`                                 | Vitest                                                                  |
| `pnpm lint` / `pnpm format`                 | Biome                                                                   |
| `pnpm verify`                               | Ejecuta lint, tipos y pruebas, igual que GitHub Actions                 |
| `pnpm check:backend` / `pnpm smoke:backend` | Comprueba funciones y consultas reales del backend seleccionado         |
| `pnpm --filter @fm-notes/backend deploy`    | Despliega las funciones de Convex a producción                          |
| `pnpm --filter @fm-notes/desktop dist`      | Instaladores de escritorio (electron-builder)                           |

La URL de Convex se lee de `packages/backend/.env.local` (`CONVEX_URL`) en tiempo de build; para producción pasa `VITE_CONVEX_URL` con la URL del despliegue de producción.

## Validación y publicación

El workflow `CI and release` ejecuta `pnpm verify` en cada PR a `main` y en cada push a `main`
o a una etiqueta `v*`. Las PR no acceden a secretos ni despliegan producción.

En una publicación, todas las etapas usan el mismo commit:

1. Lint, tipos y pruebas.
2. Validación de la configuración y elección de la versión.
3. Compilación web y empaquetado de instaladores Linux/Windows en paralelo.
4. Comprobación de que la clave de Convex apunta a `VITE_CONVEX_URL` y despliegue del backend.
5. Comprobación de todas las funciones usadas por el cliente y consultas reales de lectura.
6. Publicación de los artefactos ya compilados en Vercel y GitHub Releases.

Si falla una compilación, el backend no se despliega y las publicaciones no empiezan.
`pnpm verify` comprueba los tipos antes de compilar. El despliegue omite la comprobación
duplicada de Convex porque su CLI no encuentra el compilador instalado en la raíz del monorepo.
GitHub Releases exige los instaladores y sus archivos de actualización antes de publicar.
GitHub y Vercel publican por separado, así que uno puede completar la publicación aunque el otro
falle. Los cambios del backend deben mantener compatibilidad con los clientes ya instalados.

Los despliegues de producción se serializan con el grupo de concurrencia `production-release`.
Vercel no publica automáticamente `main` desde Git; Actions controla la publicación de producción.
Las previews de otras ramas siguen usando la integración Git y el backend de desarrollo.

Configura estos valores en GitHub Actions:

| Tipo     | Nombre              | Uso                                              |
| -------- | ------------------- | ------------------------------------------------ |
| Secreto  | `CONVEX_DEPLOY_KEY` | Clave del backend de producción                  |
| Secreto  | `VERCEL_TOKEN`      | Acceso al proyecto web de Vercel                 |
| Variable | `VITE_CONVEX_URL`   | URL del backend de producción                    |
| Variable | `VERCEL_ORG_ID`     | `orgId` del archivo local `.vercel/project.json` |
| Variable | `VERCEL_PROJECT_ID` | `projectId` del mismo archivo                    |

La falta de cualquier valor detiene el flujo antes del despliegue del backend. La CLI de Vercel
está fijada en `VERCEL_CLI_VERSION` para ambos jobs. El uso de `--prebuilt` evita reconstruir
la web durante la publicación, siguiendo la [guía oficial de pipelines externos de Vercel](https://vercel.com/docs/git/external-pipelines).

Para comprobar el backend localmente, usa `VITE_CONVEX_URL=<url> pnpm check:backend` y
`VITE_CONVEX_URL=<url> pnpm smoke:backend`. La primera orden solo lee metadatos con la sesión o clave
de Convex disponible. La segunda solo llama a `/api/query`, nunca a mutaciones: verifica notas,
etiquetas, pendientes, archivados y búsqueda. Si hay notas o etiquetas, también comprueba sus
consultas por id. No imprime contenido de documentos y rechaza errores de Convex incluso con HTTP 200.

Para exigir las validaciones antes de aceptar cambios en `main`, configura además una regla de
protección de rama que requiera una PR y el check `Validate`. El workflow controla las publicaciones;
las reglas de protección se configuran por separado en GitHub.

## Estructura

```
apps/
  web/        Vite SPA: monta @fm-notes/app con la plataforma web
  desktop/    Electron (electron-vite): main · preload · renderer
packages/
  backend/    Convex: schema.ts, consultas, mutaciones, acción de previsualización de enlaces
  core/       Validadores del contenido de elementos (convex/values) y reglas puras
  platform/   Lo que cambia entre navegador y Electron (abrir enlaces, incrustar webs)
  elements/   Registro de tipos de elemento: un archivo por tipo en src/kinds
  app/        Núcleo de la UI: features, rutas, mutaciones optimistas
  ui/         Sistema de diseño (Tailwind v4) y primitivos
  tsconfig/   Presets de TypeScript compartidos
```

Reglas de dependencia: `core` no depende de ningún paquete interno; `backend` usa `core` para validar y derivar campos; `elements` no conoce Convex (recibe `ElementLike`); `app` habla con Convex mediante `api` de `@fm-notes/backend`; las `apps/*` solo ensamblan.

### Componentes de UI

`packages/ui` usa componentes de shadcn/ui con Base UI y mantiene los tokens de diseño de la aplicación. Para incorporar un componente, ejecuta `pnpm dlx shadcn@latest add <componente>` desde `packages/ui` y adapta sus estilos a esos tokens antes de usarlo. En particular, `accent` es el color principal de FM Notes, mientras que en shadcn suele representar un fondo interactivo suave; usa `surface-muted` cuando corresponda. Revisa los archivos existentes antes de aceptar sobrescrituras del CLI.

### Añadir un tipo de elemento

1. Validador del payload en `packages/core/src/models/element.ts` y añadirlo a `elementPayload`.
2. Vista/editor en `packages/elements/src/kinds/<tipo>.tsx`.
3. Registrarlo en `packages/elements/src/registry.ts` (TypeScript exige que esté).

## Estado actual

- **Sin autenticación**: cualquiera con la URL del despliegue puede leer y escribir. Válido para desarrollo; añadir Convex Auth antes de publicar.
- **Sin modo offline persistente**: Convex reintenta las mutaciones mientras la pestaña sigue abierta, pero no guarda cambios si la app se cierra sin conexión.
