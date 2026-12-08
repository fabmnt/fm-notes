# @fm-notes/backend

Backend Convex de FM Notes. Web y escritorio se suscriben a las mismas consultas, así que cualquier cambio aparece en todos los clientes en tiempo real.

```bash
pnpm --filter @fm-notes/backend dev      # primera vez: crea/enlaza el despliegue y escribe .env.local
pnpm --filter @fm-notes/backend deploy   # despliegue de producción
```

`convex/_generated/` se versiona: los demás paquetes importan los tipos de `api` sin tener que arrancar Convex.
