# Errores del sistema (panel admin y técnico)

Diagnóstico y correcciones del 2026-11-28. Base de prueba: `dmc_test_demo0001` (seed de volumen), build de
producción en el puerto 3200 (`scripts/demo-local.mjs`). El servidor se cayó a media revisión por falta de
memoria del equipo (1,1 GB libres): **lo marcado «sin verificar en navegador» solo está probado con typecheck,
lint y pruebas unitarias o de componentes**. No se consultó producción (DMC_Core).

Severidad: **alta** rompe un flujo o pierde datos · **media** se nota y molesta · **baja** detalle.

## Resumen

| id | pantalla | sev. | estado |
|---|---|---|---|
| B-01 | Buscadores (todos) | media | corregido, sin verificar en navegador |
| B-02 | Desplegables (selects buscables, multiselección, menú Descargar, calendario del técnico) | media | corregido, sin verificar en navegador |
| B-03 | Nueva visita, Agregar visita (técnico) | alta | corregido (causa encontrada); flujo completo sin verificar |
| B-04 | Comuna (Mall, Sucursal, Alta masiva) | media | corregido |
| B-05 | Sucursales, Clientes, Malls, Problemas: ← pierde filtros | media | corregido, sin verificar en navegador |
| B-06 | Visitas: ← del navegador reescrito por la caja de búsqueda | baja | corregido |
| B-07 | Menú lateral: rol largo parte la línea | baja | corregido |
| B-08 | Menú lateral: enlaces se vuelven a montar en cada render | baja | corregido |
| B-09 | Historiales de fichas y Sucursales: doble pedido al cargar en modo estricto | baja | corregido |
| B-10 | Consola: 404 de `/_vercel/insights` y `/_vercel/speed-insights` fuera de Vercel | baja | pendiente (decidir) |
| B-11 | Autocompletado de comuna: la lista sugerida del navegador no ignora tildes | baja | pendiente (cambio visual) |
| B-12 | Revisión completa (sección 2 del pedido) | — | pendiente: requiere el servidor |

## Detalle

### B-01 · Buscadores: comportamiento distinto en cada pantalla
- **Reproducir:** escribir letra por letra en cada buscador (sondeo con Playwright: `maipu`, con 0 y 40 ms entre
  teclas y con 500 ms de latencia de red simulada).
- **Resultado del sondeo (build de producción):** en **ninguno** se perdió el foco, el valor ni la posición del
  cursor: Visitas, Problemas, Clientes, Malls, Sucursales, Checklist, Usuarios (4 pestañas), historial de las
  fichas de Cliente, Mall y Sucursal, «Tiendas del mall». «maipu» encuentra «Maipú» en Visitas, Malls, Sucursales
  y Tiendas. El síntoma «no se puede escribir» **no se reprodujo** con build de producción; no se probó con
  `next dev` ni contra DMC_Core.
- **Causas reales encontradas** (lo que sí estaba mal):
  - cada lista con servidor tenía su propio debounce (350 ms en Visitas, 220 ms en el resto), **ningún pedido se
    cancelaba** (solo se descartaba con un contador) y un ref «primera» que en modo estricto (dev) pedía dos veces;
  - 4 normalizaciones distintas (`sinTildes`, `normV` ×2, `sinTilde`), una sin `trim`;
  - en Visitas, la caja no seguía a la URL: al volver con ← re-imponía lo escrito (B-06);
  - al ir a una ficha y volver se perdían filtros y página (B-05);
  - mientras carga no había esqueleto en la tabla.
- **Corrección:** `lib/ui/normalizar.ts` (una sola `normalizar()`; las demás son alias) y `lib/ui/busqueda.ts`
  (`useBusquedaServidor`: 250 ms, `AbortController`, sin pedido inicial duplicado, toma lo que manda
  `router.refresh`, `lento` → `SkFilas` en la tabla tras 300 ms sin respuesta; `useAtajoBuscar` para «/»).
  Usado en Sucursales y en el historial de las fichas de Cliente, Mall y Sucursal; Visitas usa las mismas
  constantes (navega por URL). Las acciones de servidor de Next no aceptan señal: el pedido se aborta del lado
  del cliente y su respuesta se descarta.
- **Inventario:**

  | buscador | dónde filtra | estado |
  |---|---|---|
  | Visitas | servidor (URL) | 250 ms; sigue a la URL; esqueleto si tarda |
  | Problemas | cliente | al instante; búsqueda y filtros recordados |
  | Clientes | cliente | al instante; pestaña, orden, búsqueda y página recordados |
  | Malls | cliente | al instante; recordados; «/» común |
  | Sucursales | servidor | hook común; recordados; «/» común; esqueleto |
  | Checklist (8 listas) | cliente | al instante (sin cambios) |
  | Usuarios (4 pestañas) | cliente | al instante (sin cambios) |
  | Historial ficha Cliente / Mall / Sucursal | servidor | hook común; esqueleto |
  | Tiendas del mall (por palabra) | cliente | al instante (sin cambios) |
  | «Buscar por mall» en Nueva visita | — | es una casilla que cambia el select; no es buscador |
  | «Agregar un trabajo que ya existe» (Checklist) | cliente | sin cambios; no se alcanzó a sondear (hay que abrir un motivo) |
  | Autocompletado de comuna | datalist nativo | B-04 / B-11 |
  | Selects buscables y multiselección (filtros, diálogos) | cliente | `normalizar`; B-02 |
  | Campanita | — | no tiene buscador |

  «/» está donde lo tiene la demo (Visitas, Malls, Sucursales). Esc limpia en todos (`type="search"` nativo).
- **Prueba:** `tests/unidad/normalizar.test.ts`, `tests/componentes/busqueda-y-flotantes.test.tsx`
  (250 ms, aborto, sin pedido inicial).

### B-02 · Desplegables recortados o que no dan vuelta
- **Reproducir:** abrir un select buscable o la multiselección dentro de un panel lateral o una tarjeta con
  `overflow`; abrir el calendario del técnico (#tpAdd, #tpAct) cerca del borde inferior.
- **Causa:** `SelectBuscable`, `SelectMultiple`, `MenuAcciones` y el `DatePicker` del técnico se posicionaban en
  absoluto dentro del padre: los recortaba cualquier `overflow` del padre, no daban vuelta al chocar con el borde
  ni tenían ancho máximo, y el texto largo no tenía elipsis. Esc lo tomaba el panel, que se cerraba entero.
- **Corrección:** `components/ui/Flotante.tsx` (portal + Floating UI: `flip`, `shift`, `size`; ancho mínimo el del
  disparador, máximo `min(360px, 100vw − 24px)`; z-index 140, sobre hojas y menú móvil; Esc en captura de
  `window` cierra solo el desplegable y devuelve el foco; clic afuera cierra). Opciones con elipsis y `title`.
- **Menú lateral:** no hay menú desplegable de usuario (el pie es un enlace a Mi cuenta); la campanita ya era una
  hoja en portal. Ver B-07 y B-08.
- **Pendiente:** probar con los textos largos del seed a 1100/1280/1440/360 px y barras clásicas de Windows.
- **Prueba:** `tests/componentes/busqueda-y-flotantes.test.tsx`.

### B-03 · Nueva visita y Agregar visita no muestran lo guardado en el Checklist
- **Reproducir:** con el panel (o la app del técnico) abierto, otra persona guarda el Checklist con secciones o
  motivos nuevos → abrir Nueva visita / Agregar visita sin recargar.
- **Causa:** los motivos (con su sección) bajan **una vez** en el contexto del layout (`cargarReferencias`). Next
  no vuelve a pintar el layout al navegar, y `revalidatePath` en `PUT /api/checklist` solo sirve al próximo
  pedido al servidor: solo quien guardó (que hace `router.refresh`) veía lo nuevo. Los demás seguían con la lista
  vieja (motivos planos, sin grupos) hasta recargar.
- **Corrección:** `GET /api/catalogos/motivos` + `useMotivosAlDia()` (lib/ui/referencias): cada formulario pide los
  motivos al abrirse y, si cambiaron, los usa y refresca el layout. Una sola fuente: el Checklist guardado.
- **Revisado y correcto en el código:** el acta (`tfChecklist`) lee el Checklist en cada carga de la página; los
  trabajos van en el orden del motivo (`ordenEnMotivo`), con grupos y `q`; un trabajo sin grupos se marca hecho;
  un tipo sin subdetalles pide «¿Qué encontraste?»; un motivo sin trabajos muestra la nota de la demo. El guardado
  enlaza motivo→trabajo por nombre dentro de la misma transacción (claves `trim().toLowerCase()` coherentes).
- **No descartado:** que en producción los motivos no tengan sección o los trabajos no estén enlazados a sus
  motivos (datos). Para confirmarlo hace falta una consulta de solo lectura en DMC_Core (pendiente de permiso).
- **Pendiente:** la prueba de regresión completa (Checklist → Nueva visita → técnico → acta → PDF) en Playwright.

### B-04 · Comuna: «maipu» no completa la región y se guarda sin tilde
- **Causa:** `comunas.get(texto.trim())` exige el texto exacto; además la lista repetía una comuna escrita de dos
  formas en la base.
- **Corrección:** `buscarComuna()` (lib/ui/comunas) sin tildes ni mayúsculas; al salir del campo se reemplaza por
  el nombre de la lista («Maipú»). En Mall, Sucursal y Alta masiva. La lista ya no repite comunas.
- **Prueba:** `tests/unidad/normalizar.test.ts`.

### B-05 · Al volver con ← desde una ficha se pierden filtros, búsqueda y página
- **Causa:** el estado vivía en `useState` de la lista, que se desmonta al abrir la ficha.
- **Corrección:** `useRecordado` (lib/ui/filtro-recordado): JSON por pantalla en `sessionStorage`. Sucursales,
  Clientes, Malls y los filtros de Problemas (su búsqueda ya se recordaba). Visitas ya los tenía en la URL.

### B-06 · Visitas: ← del navegador
- **Causa:** la caja no seguía a `f.q`; al cambiar la URL por otro lado, el efecto volvía a navegar a lo escrito.
- **Corrección:** la caja toma `f.q` cuando la URL cambia por fuera (`VisitasTable`).

### B-07 · Menú lateral: rol largo
- **Causa:** `.me small` sin `text-overflow`; parte la línea con roles largos. **Corrección:** elipsis y `title`
  con el texto completo (también en el nombre).

### B-08 · Menú lateral: enlaces que se vuelven a montar
- **Causa:** `NavItemLink` estaba definido dentro de `AdminSidebar`: cada render creaba un componente nuevo y
  React desmontaba los enlaces (pierde el foco del teclado). **Corrección:** se sacó a nivel de módulo.
- (Los `S1`…`S6` del acta del técnico también están dentro del componente, pero se llaman como función y no
  usan hooks: no se vuelven a montar. Sin cambios.)

### B-09 · Doble pedido al cargar
- **Causa:** el ref «primera» de Sucursales y de los historiales no resiste el doble efecto del modo estricto.
- **Corrección:** el hook compara con la clave inicial.

### B-10 · 404 de Vercel Analytics en local — pendiente
`<Analytics/>` y `<SpeedInsights/>` piden `/_vercel/*`, que solo existe en Vercel; en local o en otro hosting dan
404 y un error de MIME en la consola. Propuesta: montarlos solo con `process.env.VERCEL`. No se tocó (afecta a
producción: decidir).

### B-11 · Lista sugerida de comunas con tildes — pendiente
El `<datalist>` nativo de Chrome no ignora tildes al sugerir. Corregirlo exige un combobox propio (cambio
visual): **preguntar antes**. B-04 ya evita que se guarde mal.

### B-12 · Revisión completa del sistema — pendiente
Consola y red pantalla por pantalla, formularios, fechas en `America/Santiago`, paginación en el borde, permisos
por API, invalidación tras cada acción, técnico (borrador, fotos y videos, firma, red cortada), responsivo de 320
a 1920 px y rendimiento con el seed de volumen. Requiere el servidor arriba (≥ 2,5 GB libres).
