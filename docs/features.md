# Mapa de funcionalidades

Inventario de lo que hace FM Notes hoy y de cómo debe comportarse cada función. Sirve como referencia para probar la app a mano, escribir tests y detectar regresiones.

Estado del código: commit `8f35497` (reordenación de elementos). Todo lo descrito sale de leer el código; la sección [Limitaciones y huecos conocidos](#11-limitaciones-y-huecos-conocidos) separa lo que existe en el backend pero no tiene UI.

## Índice

1. [Conceptos](#1-conceptos)
2. [Plataformas y sincronización](#2-plataformas-y-sincronización)
3. [Navegación y layout](#3-navegación-y-layout)
4. [Notas](#4-notas)
5. [Captura de elementos](#5-captura-de-elementos)
6. [Tipos de elemento](#6-tipos-de-elemento)
7. [Acciones sobre un elemento](#7-acciones-sobre-un-elemento)
8. [Reordenar elementos](#8-reordenar-elementos)
9. [Vistas globales: etiquetas, pendientes y búsqueda](#9-vistas-globales-etiquetas-pendientes-y-búsqueda)
10. [Reglas derivadas (backend)](#10-reglas-derivadas-backend)
11. [Limitaciones y huecos conocidos](#11-limitaciones-y-huecos-conocidos)

---

## 1. Conceptos

| Concepto     | Qué es                                                                                                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Nota**     | Un inbox con título. No guarda contenido propio: solo agrupa elementos.                                                                                                       |
| **Elemento** | Una pieza de contenido dentro de una nota: texto, multimedia, dibujo, enlace, lista de tareas, tabla o audio.                                                                 |
| **Etiqueta** | Nombre + color. Un elemento puede tener varias. Se crean al escribirlas, no hay pantalla de gestión.                                                                          |
| **Tarea**    | Cualquier elemento puede marcarse como tarea (estado "Pendiente" / "Hecha").                                                                                                  |
| **Estado**   | `inbox` (sin etiquetas), `organized` (con al menos una etiqueta) o `archived` (oculto de las vistas principales). El estado `inbox`/`organized` se calcula solo, no se elige. |

---

## 2. Plataformas y sincronización

### 2.1 Web y escritorio comparten núcleo

- La web (Vite, `apps/web`) y el escritorio (Electron, `apps/desktop`) montan el mismo componente `FmNotesApp`.
- La web usa rutas normales (`/notes/:id`); el escritorio usa rutas con hash (`#/notes/:id`) porque carga desde `file://`.
- La web exige `VITE_CONVEX_URL`. Si falta, la app no arranca y lanza el error "Falta VITE_CONVEX_URL".

### 2.2 Tiempo real entre clientes

- Todas las vistas leen consultas reactivas de Convex. **Comportamiento esperado:** un cambio hecho en un cliente (web o escritorio, otra pestaña u otro dispositivo) aparece en los demás sin recargar.
- Un texto que se está editando en un cliente **no** se sobrescribe con cambios remotos mientras tiene el foco; el cambio remoto se aplica cuando el editor pierde el foco.

### 2.3 Actualizaciones optimistas

Todas las mutaciones de la UI cambian la pantalla al instante y Convex confirma o revierte después:

- Crear, renombrar y borrar notas.
- Crear, editar, etiquetar, marcar como tarea, completar, archivar, reordenar y borrar elementos.

Mientras un elemento recién creado no tiene id real del servidor (id con prefijo `opt_`):

- Sus acciones (editar, etiquetar, tarea, archivar, borrar) se ignoran sin error.
- No se puede arrastrar para reordenar.
- Una nota recién creada no muestra el botón de borrar en la barra lateral.

### 2.4 Comportamiento específico de escritorio

- Ventana de 1280×820 (mínimo 800×560), título "FM Notes". Se muestra cuando está lista para pintar (sin parpadeo).
- Cualquier intento de abrir una ventana nueva se redirige al navegador del sistema.
- "Abrir" un enlace solo acepta URLs `http`/`https`; otros protocolos se ignoran.
- "Ver aquí" usa `<webview>` (no lo bloquea `X-Frame-Options`). Los webviews se crean sin preload, sin Node y con aislamiento de contexto.
- La app se cierra al cerrar todas las ventanas. Solo hay builds para Linux y Windows; macOS no está soportado.

### 2.5 Despliegue

- **Web:** Vercel compila `@fm-notes/web` y redirige cualquier ruta a `index.html` (las rutas profundas funcionan al recargar).
  - Producción usa la `VITE_CONVEX_URL` de Vercel. Las previews de cada PR (`VERCEL_ENV=preview`) usan siempre el deployment **dev** de Convex, definido en `apps/web/vite.config.ts`, para no escribir en los datos reales.
  - Vercel no despliega Convex: el backend de producción se publica a mano (`pnpm --filter @fm-notes/backend deploy`). Mientras no se haga, la web nueva convive con el backend anterior.
- **Escritorio:** al empujar un tag `v*`, GitHub Actions genera instaladores sin firmar (AppImage, deb, exe) y crea una release. Falla a propósito si falta la variable de repositorio `VITE_CONVEX_URL`. La release incluye también `latest*.yml` y `*.blockmap`, que las apps instaladas leen para actualizarse.

### 2.6 Actualizar a la última versión

Web y escritorio comparten la misma UI; cambia de dónde sale la versión nueva y cómo se aplica.

**UI común:**

- El pie de la barra lateral muestra la versión en uso y un botón **Buscar actualizaciones** (icono de flechas). Debajo, el estado: "Buscando actualizaciones…", "Tienes la última versión", "Descargando actualización (N %)", "Versión nueva lista" o "No se pudo buscar actualizaciones" (el detalle del error está en el tooltip).
- Cuando hay una versión lista aparece un aviso al pie del contenido (debajo del compositor; en móvil, encima de la barra inferior) con el botón para aplicarla. No flota, así que nunca tapa el compositor ni otros botones. Se puede cerrar con la X; la acción sigue disponible en el pie de la barra lateral.
- En desarrollo (`pnpm dev`) no se busca nada y el pie dice "Versión de desarrollo".
- **Nada se pierde al actualizar.** Antes de recargar o reiniciar, la app envía ya los guardados que esperaban a que el usuario dejara de escribir (500 ms en textos, 800 ms en dibujos) y espera a que Convex confirme todos los cambios, como mucho 5 segundos. Mientras tanto el botón dice "Guardando cambios…".

**Web:**

- Cada build publica `/version.json` con su id (fecha ISO de compilación). La versión se muestra como esa fecha.
- La app compara su id con el de `/version.json` al cargar, cada 5 minutos, al volver a la pestaña y al pulsar el botón. Cualquier id distinto cuenta como versión nueva (también un rollback). Si el servidor no termina de responder en 10 segundos, la búsqueda falla y se puede volver a intentar.
- **Recargar** guarda lo pendiente y recarga la página con el despliegue nuevo. Si tras 5 segundos algo sigue sin confirmar (por ejemplo, sin conexión), recarga igualmente y el navegador pregunta antes de salir.
- Si una pestaña de una build anterior intenta cargar una parte que se carga bajo demanda (por ejemplo, el lienzo de dibujo) y esa parte ya no existe tras un despliegue, la página guarda lo pendiente y se recarga sola con la versión nueva. Mientras tanto, esa parte muestra "No se pudo cargar el dibujo…" y el resto de la nota sigue funcionando. Lo hace como mucho una vez por build para no entrar en bucle si la versión nueva también falla.

**Escritorio (`electron-updater`, feed en las releases de GitHub):**

- Busca al arrancar y cada hora. La versión se muestra como el semver de la release (`0.3.0`).
- Windows (NSIS), Linux AppImage y Linux deb: descarga en segundo plano y ofrece **Reiniciar**, que guarda lo pendiente, instala y vuelve a abrir la app. Si el usuario cierra la app sin reiniciar, se instala al salir. El deb pide la contraseña del sistema para instalar.
- Si los cambios no se pueden guardar en 5 segundos (por ejemplo, sin conexión), la app no se cierra y pregunta: "Hay cambios que no se pudieron guardar. Si actualizas ahora, se perderán.", con **Actualizar igualmente** y **Cancelar**.
- Un AppImage ejecutado sin su runtime (carpeta `linux-unpacked`) no puede actualizarse: el pie dice "Versión de desarrollo".

---

## 3. Navegación y layout

### 3.1 Rutas

| Ruta             | Vista                                                       |
| ---------------- | ----------------------------------------------------------- |
| `/`              | Inicio: icono y texto "Crea una nota y empieza a escribir." |
| `/notes/:noteId` | Nota (inbox de elementos + barra de captura)                |
| `/tags/:tagId`   | Elementos con esa etiqueta                                  |
| `/tasks`         | Pendientes                                                  |
| `/search?q=…`    | Búsqueda                                                    |

### 3.2 Barra lateral (escritorio ≥ `md`)

Siempre visible a la izquierda (ancho 256 px). Contiene, en este orden:

1. Botón **Nueva nota**.
2. Enlaces **Buscar** y **Pendientes**.
3. Sección **Notas**: notas no archivadas, ordenadas por última modificación (la más reciente arriba). Las notas sin título se muestran como "Sin título". La nota activa aparece resaltada.
4. Sección **Etiquetas**: todas las etiquetas ordenadas por nombre, con un `#` del color de la etiqueta.

### 3.3 Móvil (< `md`)

- La barra lateral se convierte en un cajón que entra desde la izquierda, con fondo oscuro detrás.
- Abajo hay una barra fija con 4 botones: **Menú** (abre/cierra el cajón), **Buscar**, **Pendientes** y **Nueva**. La barra respeta el área segura inferior (notch).
- El cajón se cierra al tocar el fondo, la X de su cabecera, cualquier enlace o al crear una nota.
- Mientras el cajón está abierto, Buscar/Pendientes no se marcan como activos.

---

## 4. Notas

### 4.1 Crear nota

- Desde **Nueva nota** (barra lateral) o **Nueva** (barra móvil).
- **Esperado:** se crea una nota sin título, aparece arriba de la lista y la app navega a ella.

### 4.2 Ver nota

Layout tipo chat:

- **Cabecera fija** con el título editable y el botón de borrar.
- **Centro** con la lista de elementos (sin archivados), en su orden manual.
- **Abajo** la barra de captura.

Estados:

| Situación                      | Qué se ve                                                    |
| ------------------------------ | ------------------------------------------------------------ |
| Cargando la nota               | Nada                                                         |
| La nota no existe (o se borró) | "Esta nota ya no existe."                                    |
| Cargando elementos             | "Cargando…"                                                  |
| Sin elementos                  | "Inbox vacío. Escribe abajo para añadir tu primer elemento." |

- Tras capturar un elemento, la vista hace scroll suave hasta el final.

### 4.3 Renombrar nota

- El título se edita en línea; placeholder "Sin título".
- Se guarda en cada pulsación y actualiza la fecha de modificación, así que la nota sube al primer puesto de la barra lateral.

### 4.4 Borrar nota

Dos puntos de entrada, ambos con confirmación en dos pasos:

- **Cabecera de la nota:** icono papelera → botones **Eliminar** / **Cancelar**.
- **Barra lateral:** icono papelera (en escritorio aparece al pasar el ratón o con foco; en móvil siempre visible) → ✓ / ✗.

**Esperado al confirmar:**

- Si la nota borrada es la abierta, la app navega a la siguiente nota disponible (que no sea optimista) o a `/` si no queda ninguna.
- En el servidor se borran la nota, todos sus elementos (incluidos los archivados), sus relaciones con etiquetas y los archivos subidos (imágenes, vídeos, audios).
- Las etiquetas en sí **no** se borran.

### 4.5 Actividad de la nota

- Crear un elemento actualiza la fecha de modificación de la nota (sube en la lista).
- Editar, etiquetar o reordenar elementos **no** cambia la fecha de la nota.

---

## 5. Captura de elementos

La barra de captura está al pie de cada nota. Todo lo capturado se añade **al final** de la nota con estado `inbox`.

### 5.1 Editor de texto enriquecido

- Editor TipTap con placeholder "Escribe una nota, pega un enlace o suelta un archivo…".
- Barra de formato: negrita, cursiva, subrayado, tachado, código en línea, encabezado (H2), lista con viñetas, lista numerada, cita y bloque de código. El botón activo se resalta. Pulsar un botón de formato no quita el foco del editor.
- También acepta atajos de teclado y sintaxis Markdown de StarterKit (`**`, `#`, `-`, `>`, etc.).
- Acepta **imágenes** dentro del texto (ver 5.5): se pueden escribir párrafos arriba y abajo de cada imagen y todo se envía como **un solo elemento** de texto. En el composer las imágenes se ven más pequeñas (alto máx. 160 px).

### 5.2 Enviar

| Tecla                           | Comportamiento                                                                    |
| ------------------------------- | --------------------------------------------------------------------------------- |
| `Enter`                         | Envía, excepto dentro de una lista o bloque de código (ahí crea línea/ítem nuevo) |
| `Shift+Enter` / `Alt+Enter`     | Salto de línea, no envía                                                          |
| `Ctrl+Enter` / `Cmd+Enter`      | Envía siempre, incluso dentro de listas o código                                  |
| Botón ↑                         | Envía y devuelve el foco al editor                                                |
| `Enter` durante composición IME | No envía                                                                          |

- Si no hay texto (o solo espacios) ni imágenes, no se envía nada y el botón ↑ está deshabilitado. Un contenido con solo una imagen sí se envía.
- Mientras se sube una imagen, el botón ↑ muestra un indicador de carga y no se puede enviar (tampoco con `Enter`).
- Tras enviar, el editor se vacía.

### 5.3 Detección de enlaces

- Si el texto enviado es **únicamente** una URL `http(s)` (sin espacios) y no hay imágenes, se crea un elemento **Enlace**, no un texto. El formato del editor se descarta.
- En cualquier otro caso se crea un elemento **Texto** con el documento enriquecido y su texto plano recortado.

### 5.4 Botones de elementos vacíos

- **Tareas**, **Tabla** y **Dibujo** crean al instante un elemento vacío de ese tipo:
  - Tareas: lista sin ítems.
  - Tabla: 2 columnas ("Columna 1", "Columna 2") y 1 fila vacía.
  - Dibujo: lienzo vacío.

### 5.5 Archivos

Tres formas de adjuntar, todas aceptan varios archivos a la vez:

- Botón **Archivo** (selector del sistema; se puede volver a elegir el mismo archivo).
- **Arrastrar y soltar** sobre la barra de captura (aparece un borde de acento mientras se arrastra).
- **Pegar** archivos en el editor (texto pegado se comporta normal).

Cada archivo se sube al storage de Convex y luego:

- `image/*` → se inserta **dentro del editor**, en la posición del cursor, sin crear un elemento todavía. Se envía junto al texto (ver 5.1).
- `audio/*` → elemento **Audio** con duración 0 y sin transcripción.
- Cualquier otro tipo (vídeo, documentos…) → elemento **Multimedia** propio (nombre, tipo MIME, tamaño, pie vacío).
- Sin tipo MIME → se trata como `application/octet-stream`.
- Si la subida falla, no se crea el elemento ni se inserta la imagen (el error no se muestra en la UI).

### 5.6 Grabar nota de voz

- Botón **Grabar** pide permiso de micrófono y empieza a grabar; pasa a **Detener** con un cuadrado rojo.
- Al detener se liberan las pistas del micrófono, se sube el audio y se crea un elemento **Audio** con la duración medida.
- Funciona igual en navegador y Electron (MediaRecorder).

---

## 6. Tipos de elemento

Cada tipo tiene una vista/editor propio (`packages/elements/src/kinds`). Todos guardan vía `updatePayload`.

### 6.1 Texto

- Editor TipTap en línea, mismo formato que la captura (sin barra de herramientas visible; usa atajos y Markdown).
- Puede contener **imágenes** con texto arriba o abajo. Pegar o soltar una imagen dentro de un texto existente la sube y la inserta en el cursor.
- Las imágenes se ven igual en todos los elementos: **centradas**, alto máx. 320 px y nunca más anchas que el elemento. Al hacer clic (o `Enter` con el foco en ella) se abre un visor con la imagen a **tamaño real** (con scroll si no cabe); se cierra con `Escape`, el botón ✕ o clic fuera.
- El documento guarda solo el id de storage de cada imagen; el servidor devuelve sus URLs en `fileUrls`.
- Guarda con debounce de 500 ms.
- Respeta cambios remotos cuando no tiene el foco (ver 2.2).

### 6.2 Multimedia

| Tipo MIME       | Vista                                                                                                                                                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `image/*`       | Formato anterior: igual que las imágenes del texto (centrada, alto máx. 320 px, visor a tamaño real). Las imágenes nuevas van dentro de un **Texto**; la migración `migrations:mediaImagesToText` convierte las antiguas |
| `video/*`       | Reproductor de vídeo con controles                                                                                                                                                                                       |
| Otro            | Enlace de descarga con el nombre del archivo                                                                                                                                                                             |
| Sin URL todavía | Bloque gris animado (cargando)                                                                                                                                                                                           |

### 6.3 Dibujo

- Lienzo Excalidraw de 384 px de alto. La librería (~1 MB) se carga solo cuando aparece un dibujo.
- Guarda con debounce de 800 ms y solo si la escena cambió de verdad (firma por id/versión de cada figura y por archivos incrustados).
- La escena inicial se lee solo al montar: cambios remotos en un dibujo abierto no se reflejan hasta volver a montar la vista.

### 6.4 Enlace

- Al crearlo, el servidor programa la descarga de la vista previa (`links.unfurl`) una sola vez para todos los clientes.
- Mientras tanto muestra la URL como título y "Cargando vista previa…".
- **Vista previa obtenida:** miniatura (o icono de globo), favicon (se oculta si no carga), nombre del sitio (o dominio), título y descripción (2 líneas máx.).
- **Si la descarga falla** (timeout de 8 s, error de red, destino privado), se guarda la vista previa vacía con fecha, así que desaparece "Cargando…" y se ve la URL y el dominio.
- **Protección SSRF:** solo `http(s)`; rechaza `localhost`, `*.local`, `*.internal`, rangos privados IPv4 (10/8, 172.16/12, 192.168/16, 127/8, 0/8, 169.254/16) e IPv6 locales (`::1`, `fc..`, `fd..`). Solo comprueba el nombre del host, no la IP resuelta.
- Lee hasta 512 KB de HTML; metadatos de Open Graph, Twitter o `<title>`. Las URLs relativas de imagen/favicon se resuelven contra la URL final (tras redirecciones), y esa URL final es la que se muestra en la vista previa; la URL guardada en el elemento no cambia.
- **Ver aquí / Cerrar vista:** incrusta la web (iframe con sandbox en la web, `<webview>` en escritorio) de 512 px de alto. En la web muchas páginas no se ven por `X-Frame-Options`.
- **Abrir:** pestaña nueva (`noopener,noreferrer`) en la web; navegador del sistema en escritorio.

### 6.5 Tareas (checklist)

- Cada ítem tiene casilla; los completados aparecen tachados y atenuados.
- Botón ✗ para quitar un ítem (visible al pasar el ratón).
- Campo "Nueva tarea…": `Enter` añade el ítem (texto recortado; vacío se ignora) y limpia el campo.
- Guarda en cada cambio (sin debounce).
- Una lista con al menos un ítem sin marcar cuenta como **pendiente** (aparece en Pendientes).

### 6.6 Tabla

- Encabezados y celdas son campos de texto editables.
- **+** en la cabecera añade una columna "Columna N"; **+ fila** añade una fila vacía.
- Desplazamiento horizontal si no cabe.
- Guarda en cada pulsación (sin debounce).
- No se pueden borrar filas ni columnas.

### 6.7 Audio

- Reproductor con controles (bloque gris mientras no hay URL).
- Debajo: duración redondeada en segundos y, si existe, la transcripción.

---

## 7. Acciones sobre un elemento

Un elemento se muestra en dos variantes:

- **`note`** (dentro de una nota): vista limpia; al pasar el ratón aparece una tarjeta con borde. Asa de arrastre a la izquierda y menú ⋮ a la derecha (en escritorio solo visibles al pasar el ratón o con foco; en móvil siempre).
- **`card`** (etiquetas, pendientes, búsqueda): tarjeta con icono y nombre del tipo arriba; borde discontinuo si el estado es `inbox`; campo de etiqueta siempre visible al pie.

### 7.1 Menú ⋮

| Opción                           | Dónde           | Comportamiento                                                                                                                                   |
| -------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Expandir                         | Ambas           | Abre el elemento en grande en un diálogo, editable (el dibujo gana alto). Se cierra con `Escape`, ✕ o clic fuera y guarda lo pendiente al cerrar |
| Añadir etiqueta                  | Solo en notas   | Muestra un campo de etiqueta en el pie y lo enfoca                                                                                               |
| Marcar como tarea / Quitar tarea | Ambas           | Alterna la tarea (nueva tarea = pendiente)                                                                                                       |
| Archivar                         | Ambas           | Pasa a `archived`                                                                                                                                |
| Eliminar                         | Ambas (en rojo) | Borra definitivamente, **sin confirmación**                                                                                                      |

- El menú se abre hacia arriba si quedan menos de 220 px por debajo **dentro de la lista con scroll** (no de la ventana) y hay más espacio arriba, para que el composer no lo tape.
- Se cierra al elegir una opción, al hacer clic fuera o con `Escape` (el foco vuelve al botón ⋮).

### 7.2 Etiquetas

- **Añadir:** escribir un nombre y pulsar `Enter`. Se quitan espacios y un `#` inicial; vacío se ignora.
  - Si existe una etiqueta con ese nombre exacto (sensible a mayúsculas), se reutiliza; si no, se crea con un color estable derivado del nombre (paleta de 8 colores).
  - Si el elemento ya la tiene, no pasa nada.
  - La etiqueta nueva aparece al instante en la barra lateral.
- **En notas**, el campo se cierra con `Escape`, al enviar, o al perder el foco si está vacío.
- **Quitar:** clic en el chip `#nombre` del elemento.
- Tener al menos una etiqueta cambia el estado a `organized`; quitar la última lo devuelve a `inbox` (salvo archivados).

### 7.3 Tarea

- Chip **Pendiente** (círculo ámbar) o **Hecha** (check verde). Clic alterna entre ambos.
- Un elemento marcado como tarea y no hecho aparece en Pendientes; al marcarlo como hecho desaparece de allí.

### 7.4 Archivar

- **Esperado:** desaparece de la nota, de Pendientes y de la búsqueda.
- **Sigue apareciendo** en la vista de su etiqueta (ver 11).
- Su estado queda fijo en `archived` aunque se cambien etiquetas.

### 7.5 Eliminar

- Borra el elemento, sus relaciones con etiquetas y sus archivos subidos (multimedia, audio o las imágenes incrustadas en un texto).
- Desaparece al instante de todas las vistas.

---

## 8. Reordenar elementos

Solo dentro de una nota y solo si tiene más de un elemento.

### 8.1 Con puntero (ratón o táctil)

- Arrastrar desde el asa ⋮⋮. El arrastre empieza tras mover 4 px (un clic sin mover no hace nada).
- Solo botón principal del ratón.
- Durante el arrastre: el elemento queda semitransparente, aparece una línea de acento en el punto de destino, el cursor es "grabbing", no se puede seleccionar texto y el contenido de los elementos no recibe clics.
- **Auto-scroll** cuando el puntero está a menos de 56 px del borde superior o inferior del área con scroll (más rápido cuanto más cerca).
- Soltar confirma. `Escape` o la cancelación del puntero abortan sin cambios.
- Soltar en la misma posición no envía nada.

### 8.2 Con teclado

- Con el foco en el asa: `↑` sube una posición, `↓` baja una posición. No hace nada en los extremos.

### 8.3 Reglas de orden (servidor)

- Orden fraccional: el nuevo valor es el punto medio entre los vecinos; al principio/final es ±1.
- Si los vecinos están demasiado juntos (diferencia < 1e-6 o el punto medio coincide con uno de ellos), el servidor renumera todos los elementos de la nota a 1, 2, 3…
- Los vecinos que pertenecen a otra nota se ignoran.
- Los vecinos optimistas (aún sin id real) se saltan al calcular la posición.
- Los elementos archivados conservan su orden pero no se ven.

---

## 9. Vistas globales: etiquetas, pendientes y búsqueda

Las tres usan la variante `card` (sección 7) y no permiten reordenar.

### 9.1 Vista de etiqueta (`/tags/:tagId`)

- Título `#nombre` en el color de la etiqueta.
- Lista todos los elementos con esa etiqueta, de cualquier nota, en el orden en que se etiquetaron.
- Vacía: "Nada con esta etiqueta todavía."
- Si la etiqueta no existe (o la lista no ha cargado), no se muestra nada.

### 9.2 Pendientes (`/tasks`)

- Incluye elementos no archivados que sean:
  - una tarea no hecha, o
  - una lista de tareas con algún ítem sin marcar.
- Orden: modificados más recientemente primero.
- Vacía: "Sin tareas pendientes."

### 9.3 Búsqueda (`/search?q=…`)

- Campo con foco automático. El término vive en la URL (`?q=`) y se reemplaza en el historial al escribir (no llena el botón "atrás").
- Con el campo vacío no se muestra lista ni se consulta nada.
- Búsqueda de texto completo de Convex sobre todas las notas; devuelve hasta 50 coincidencias y luego descarta las archivadas.
- Vacía: "Sin resultados."

Qué se indexa por tipo:

| Tipo       | Texto buscable                            |
| ---------- | ----------------------------------------- |
| Texto      | Texto plano                               |
| Enlace     | Título, descripción, sitio y URL          |
| Tareas     | Texto de cada ítem                        |
| Tabla      | Nombres de columnas y contenido de celdas |
| Multimedia | Nombre de archivo y pie                   |
| Audio      | Transcripción (hoy siempre vacía)         |
| Dibujo     | Nada                                      |

---

## 10. Reglas derivadas (backend)

Toda escritura de un elemento pasa por `withDerived` (`packages/backend/convex/lib/elements.ts`), que recalcula:

| Campo        | Regla                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------- |
| `status`     | `archived` se mantiene; si no, `organized` con ≥ 1 etiqueta, `inbox` sin etiquetas          |
| `pending`    | `false` si está archivado; `true` si es tarea no hecha o lista de tareas con ítems abiertos |
| `searchText` | Texto según la tabla de 9.3                                                                 |
| `updatedAt`  | Ahora                                                                                       |

Otras invariantes:

- El contenido de cada tipo se valida en el servidor con los validadores de `packages/core/src/models/element.ts`; un payload con forma incorrecta se rechaza.
- Las etiquetas se guardan dos veces: en `elements.tagIds` (para pintar chips) y en la tabla puente `elementTags` (para consultar por etiqueta). Ambas se actualizan juntas en `setTag`.
- Las mutaciones optimistas del cliente (`packages/app/src/data/mutations.ts`) replican estas mismas reglas usando las funciones de `@fm-notes/core`.

Tests existentes (`packages/core/src/services/organize.test.ts`, Vitest) cubren `deriveStatus`, `isPending`, detección de URL al capturar, `toggleIn`, `orderBetween` y `searchableText` de tablas.

---

## 11. Limitaciones y huecos conocidos

Comportamiento actual que puede sorprender. Se lista para no confundirlo con un bug nuevo.

### Seguridad y datos

- **Sin autenticación:** cualquiera con la URL del despliegue de Convex lee y escribe todo.
- **Sin modo offline persistente:** si se cierra la app sin conexión, se pierden los cambios no confirmados.

### Existe en backend, sin UI

- **Borrar etiqueta** (`tags.remove`): quita la etiqueta de todos sus elementos y la borra. No hay botón que la llame, así que las etiquetas no se pueden borrar ni renombrar desde la app.
- **Archivar nota** (`notes.setArchived` y el hook `useSetNoteArchived`): no se usa en ninguna vista.
- **Campos sin uso:** `notes.pinned`, `action.dueAt` (fecha límite), `media.caption` (no editable), `audio.transcript` (nunca se rellena).

### Comportamientos a tener en cuenta

- **No hay forma de desarchivar** un elemento ni de ver los archivados, salvo en la vista de su etiqueta.
- **La vista de etiqueta muestra elementos archivados** (la consulta `byTag` no los filtra, a diferencia de nota, pendientes y búsqueda).
- **Eliminar un elemento no pide confirmación** (borrar una nota sí).
- **Audios subidos como archivo** muestran "0 s" porque no se calcula su duración.
- **Imágenes quitadas de un texto** siguen en el storage hasta que se borra el elemento (no se limpian al editar, para que deshacer funcione).
- **Errores silenciosos:** fallos de subida o permiso de micrófono denegado no se muestran al usuario.
- **Tablas y listas de tareas** guardan en cada pulsación (sin debounce), a diferencia de texto (500 ms) y dibujo (800 ms).
- **Renombrar una nota** reordena la barra lateral en cada pulsación.
- **Etiquetas sensibles a mayúsculas:** `Trabajo` y `trabajo` son etiquetas distintas.
- **Modo oscuro:** hay estilos para la clase `.dark`, pero nada la activa hoy.
- **SSRF:** la comprobación de destinos privados mira el nombre del host, no la IP resuelta; un dominio público que apunte a una IP privada pasaría el filtro.
