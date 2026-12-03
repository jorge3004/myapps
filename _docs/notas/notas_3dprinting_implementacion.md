# 3DPrinting: lo que ya está implementado

> **Notas técnicas históricas:** Estas notas documentan etapas de implementación y pruebas anteriores. Algunas descripciones y próximos pasos pueden estar desactualizados; verificar el código y las pruebas antes de considerarlos vigentes. Ver el [inventario de JIR3D](../jir3d/04-current-state-inventory.md) y la [lista de pendientes](../PENDIENTES.md).

Documenta el código **nuevo** de `apps/3dprinting`. El análisis histórico del repo original y sus propuestas están en [notas_3dprinting.md](../jir3d/archive/notas_3dprinting.md); la copia de referencia en [_reference/](../../archive/legacy/apps/3dprinting/_reference/README.md).

## Paso 1 de migración: contrato y permisos (2026-10-30)

- Contrato tipado en [contracts/printer.ts](../../archive/legacy/apps/3dprinting/backend/src/contracts/printer.ts) (`Printer`, `PrinterStateReport`, `PrinterCommand`, `PRINTER_SCOPES`) y [contracts/events.ts](../../archive/legacy/apps/3dprinting/backend/src/contracts/events.ts) (`ServerEvents`: mapa evento → payload, y `printerRoom`).
- Permisos: el mecanismo vive en la app principal; el vocabulario (`printers`) en 3dprinting. Scopes `3dprinting:read:printers` / `3dprinting:write:printers`.
- App principal: [authorizationService.ts](../../archive/legacy/backend/src/services/authorizationService.ts) añade `read:printers` a `user` y `read/write:printers` a `editor`; [devBootstrap.ts](../../archive/legacy/backend/src/seeds/devBootstrap.ts) registra la app `3dprinting` (con API key de desarrollo) y el rol admin de `jorge`.
- Permisos por impresora concreta ("puede ver la 3 pero no la 4"): se guardarán en la base de 3dprinting, no en los scopes de la app principal. Pendiente.
- Estados del `_reference` mapeados: `estado` → `status`, `nozzleTemp`/`bedTemp` → `temperatures`, `comando` → `PrinterCommand`, `lastSeen` → `lastSeen` (ISO).

Orden restante: 2) CRUD de impresoras (ruta → controlador → servicio → repositorio Memory/MySQL) con `requireScope`; 3) endpoint de reporte del plugin; 4) cliente Python tipado; 5) frontend; 6) SSE.

## Paso 2: CRUD de impresoras (2026-10-30)

Capas en `apps/3dprinting/backend/src/`, mismo patrón que el backend principal:
[routes/printerRoutes.ts](../../archive/legacy/apps/3dprinting/backend/src/routes/printerRoutes.ts) → [controllers/printerController.ts](../../archive/legacy/apps/3dprinting/backend/src/controllers/printerController.ts) → [services/printerService.ts](../../archive/legacy/apps/3dprinting/backend/src/services/printerService.ts) → [repositories/printerRepository.ts](../../archive/legacy/apps/3dprinting/backend/src/repositories/printerRepository.ts) (contrato) + [MemoryPrinterRepository.ts](../../archive/legacy/apps/3dprinting/backend/src/repositories/MemoryPrinterRepository.ts).

- Endpoints `/api/printers`: `GET /`, `GET /:id` (`read:printers`); `POST /`, `PATCH /:id`, `DELETE /:id` (`write:printers`).
- Autenticación en [auth/auth.ts](../../archive/legacy/apps/3dprinting/backend/src/auth/auth.ts): verifica el JWT con el mismo `JWT_SECRET` del backend principal y lee `scopes`. `hasScope` replica la semántica de `hasRequiredScope` (duplicada a propósito por ahora; candidata a extraerse a `packages/`).
- `JWT_SECRET` es obligatorio al arrancar ([config.ts](../../archive/legacy/apps/3dprinting/backend/src/config.ts)); ver `sample.env`.
- Tests: [printers.test.ts](../../archive/legacy/apps/3dprinting/backend/src/tests/printers.test.ts) con `npm test` (3 pasan). Smoke HTTP: anónimo 401, solo-lectura creando 403, escritor 201, nombre vacío 400, borrar 204, luego 404.
- Decisión de tiempo real: SSE para el estado (servidor → navegador) y `POST` para comandos; Socket.IO solo si luego hay tráfico bidireccional intenso.

Siguiente: endpoint de reporte del plugin (`PrinterStateReport`) y comandos, luego repositorio MySQL.

## Paso 3: reporte del plugin y comandos (2026-10-30)

Flujo (reemplaza el `comando` ad hoc de JIR3D): el frontend hace `POST /api/printers/:id/commands` (`write:printers`, responde 202) y el comando queda en la cola de [commandQueue.ts](../../archive/legacy/apps/3dprinting/backend/src/services/commandQueue.ts). El plugin llama `POST /api/printers/:id/state` (scope **`report:printers`**, distinto de `write` para que el plugin no pueda borrar impresoras) con un `PrinterStateReport`; el backend guarda `status`/`lastSeen` y responde `{ command }` con el comando pendiente (una sola vez) o `null`.

- Validación de entradas: `parseReport` y `sendCommand` en [printerService.ts](../../archive/legacy/apps/3dprinting/backend/src/services/printerService.ts) (`start` exige `file`).
- Tipos: `PrinterReportResponse`, `isPrinterCommandType` en [printer.ts](../../archive/legacy/apps/3dprinting/backend/src/contracts/printer.ts).
- Limitación: la cola guarda un solo comando por impresora y vive en memoria; temperaturas/progreso aún no se persisten (se añadirán con SSE/MySQL).
- La API key de desarrollo de la app principal no incluye `report:printers`; el plugin necesitará un token con ese scope.

## Paso 4: SSE, estado en vivo (2026-10-30)

- `GET /api/printers/stream` (scope `read:printers`) en [streamController.ts](../../archive/legacy/apps/3dprinting/backend/src/controllers/streamController.ts). Al conectar envía `printer:list` y el último `printer:state` de cada impresora; después, cada evento nuevo. Latido `: ping` cada 25 s para que proxies no cierren la conexión.
- Bus en memoria tipado con `ServerEvents`: [eventBus.ts](../../archive/legacy/apps/3dprinting/backend/src/services/eventBus.ts). `reportState` publica `printer:state` en cuanto el plugin reporta.
- **El token va en la cabecera `Authorization`**, no en la URL (las URLs quedan en logs). `EventSource` del navegador no permite cabeceras, así que el frontend usará `fetch` con streaming (o una librería tipo `@microsoft/fetch-event-source`).
- Frecuencia: el frontend se actualiza cuando el plugin reporta. El plugin define el ritmo (JIR3D: ~2 s). Recomendado: 1–2 s imprimiendo, 5–10 s en reposo.
- Pendiente: el stream envía el estado de todas las impresoras; el filtrado por impresora/permisos finos llega con la base de datos de 3dprinting. Un solo proceso: si se escala a varios, el bus en memoria debe sustituirse por Redis o similar.

## Paso 5: frontend (2026-10-30)

Vite + React + TypeScript estricto en `apps/3dprinting/frontend/src/`:

- [api/types.ts](../../archive/legacy/apps/3dprinting/frontend/src/api/types.ts): reexporta los tipos del contrato del backend (`import type`, sin código en runtime). Si el contrato cambia, el frontend deja de compilar.
- [api/client.ts](../../archive/legacy/apps/3dprinting/frontend/src/api/client.ts): `login` (contra el backend principal con `appId: '3dprinting'`) y `sendCommand`. `ApiError` conserva el status HTTP.
- [api/stream.ts](../../archive/legacy/apps/3dprinting/frontend/src/api/stream.ts): lector SSE sobre `fetch` (necesario para enviar `Authorization`) que parsea `event:`/`data:` y solo despacha nombres conocidos de `ServerEvents`.
- [hooks/usePrinters.ts](../../archive/legacy/apps/3dprinting/frontend/src/hooks/usePrinters.ts): mantiene lista + último estado por impresora, reconecta cada 3 s y cierra sesión ante 401/403.
- [components/PrinterCard.tsx](../../archive/legacy/apps/3dprinting/frontend/src/components/PrinterCard.tsx): estado, temperaturas, progreso y botones Pausar/Reanudar/Cancelar según el estado; [LoginForm.tsx](../../archive/legacy/apps/3dprinting/frontend/src/components/LoginForm.tsx).
- [vite.config.ts](../../archive/legacy/apps/3dprinting/frontend/vite.config.ts): proxy `/identity` → backend principal (`:4000/api`) y `/api` → 3dprinting (`:4100`), sin CORS en desarrollo.

Cómo correrlo: backend principal (`:4000`), `JWT_SECRET=<el mismo> npm run dev` en `apps/3dprinting/backend`, y `npm run dev` en `apps/3dprinting/frontend` (http://localhost:5174). Requiere un usuario con acceso a la app `3dprinting`.

Verificado: `npm run build`; a través del proxy de Vite, login inválido → 401 del backend principal, stream → `printer:list` y luego `printer:state` con progreso 64 y temperaturas tras un reporte, y comando `pause` → 202. No se probó en un navegador ni el login con un usuario real.

### Por qué `JWT_SECRET` debe ser el mismo en ambos backends

El JWT lo **firma** el backend principal en el login y lo **verifica** el de 3dprinting. La firma es un HMAC con `JWT_SECRET`: con otro secreto la verificación falla y toda petición da 401. Así 3dprinting confía en el token sin consultar al backend principal. Futuro: firma asimétrica (RS256), para que 3dprinting solo tenga la clave pública.

### Problema: el frontend se queda en "reconnecting"

- **Síntoma:** login correcto, pero el panel dice `Conexión: reconnecting` y nunca ve el stream.
- **Causa:** la terminal tenía `PORT=4000` exportado. `dotenv` no sobrescribe variables ya definidas, así que el backend de 3dprinting ignoraba `PORT=4100` de su `.env`, intentaba el 4000 (ocupado por el backend principal) y no escuchaba en el 4100, donde el proxy de Vite lo busca.
- **Arreglo:** 3dprinting usa su propia variable, `PRINTING_PORT` ([config.ts](../../archive/legacy/apps/3dprinting/backend/src/config.ts) y `sample.env`).
- **Diagnóstico:** `ss -ltn | grep 4100` y `echo $PORT`; el log debe decir `listening on port 4100`.

Notas: el token se guarda en `sessionStorage` (se pierde al cerrar la pestaña; es XSS-expuesto, aceptable en desarrollo); crear o borrar una impresora ahora publica `printer:list` para que el stream la refleje.

### Crear y eliminar impresoras desde el panel

[AddPrinterForm.tsx](../../archive/legacy/apps/3dprinting/frontend/src/components/AddPrinterForm.tsx) llama `createPrinter` (`POST /api/printers`) y `PrinterCard` tiene «Eliminar» (`DELETE`). El panel no refresca a mano: el backend publica `printer:list` por el stream. Requiere `write:printers` (el admin `jorge` lo tiene). Verificado con `npm run build`; no probado en navegador.

## Paso 6: cliente Python del plugin

Código en [octoprint_myapps3d/](../../archive/legacy/apps/3dprinting/octoprint-plugin/octoprint_myapps3d), solo librería estándar:

- [contract.py](../../archive/legacy/apps/3dprinting/octoprint-plugin/octoprint_myapps3d/contract.py): `TypedDict` que reflejan [printer.ts](../../archive/legacy/apps/3dprinting/backend/src/contracts/printer.ts). `TypedDict` es nativo de Python (`typing`); no sincroniza nada solo: el espejo es manual y `mypy` lo verificaría.
- [client.py](../../archive/legacy/apps/3dprinting/octoprint-plugin/octoprint_myapps3d/client.py): `BackendClient`. Cambia la API key por un token de app en `POST {identity_url}/auth/token` (lo cachea ~59 min y lo descarta ante un 401) y reporta con `POST {printing_url}/printers/{id}/state`. La respuesta trae el comando pendiente.
- [printer_port.py](../../archive/legacy/apps/3dprinting/octoprint-plugin/octoprint_myapps3d/printer_port.py): `PrinterPort` (Protocol) y `OctoPrintPort`, que traduce los flags de OctoPrint a `status`. Permite probar sin OctoPrint.
- [reporter.py](../../archive/legacy/apps/3dprinting/octoprint-plugin/octoprint_myapps3d/reporter.py): bucle en hilo daemon. Intervalo 2 s imprimiendo/pausada, 8 s en reposo, backoff exponencial hasta 30 s si falla.
- Ajustes del plugin: `identity_url`, `printing_url`, `api_key`, `printer_id`.

**Pruebas:** `cd apps/3dprinting/octoprint-plugin && python3 -m unittest discover -s tests -v` (9 tests con servidor HTTP falso; los tests sustituyen el módulo `octoprint`). `mypy` no estaba instalado (la máquina no tiene `pip`); [mypy.ini](../../archive/legacy/apps/3dprinting/octoprint-plugin/mypy.ini) queda listo.

**Prueba de extremo a extremo** (ambos backends reales en memoria + OctoPrint simulado): token por API key, reporte, comando `pause` encolado desde el admin, el plugin lo recibe y lo ejecuta, y el backend queda en `paused`.

### Bug encontrado por esa prueba: `/auth/token` daba 401

- **Síntoma:** `Invalid API key` con la clave `3dprinting_dev_key_2026`, aunque `app1_dev_key_2026` sí funcionaba.
- **Causa:** sin cabecera `x-data-source`, [resolve.ts](../../archive/legacy/backend/src/runtime/resolve.ts) asumía `mysql` e ignoraba `DATA_SOURCE=memory`. MySQL remoto estaba disponible y no conoce la app `3dprinting`.
- **Arreglo:** si la petición no pide fuente, se usa `runtimeConfig.defaultDataSource`.
- **Reproducir:** `curl -X POST :4000/api/auth/token -H 'x-data-source: mysql' ...` → 401; con `memory` → token.

### Endurecimiento de auth (2026-10-30)

- **Token de otra app:** [auth.ts](../../archive/legacy/apps/3dprinting/backend/src/auth/auth.ts) ahora exige `appId === '3dprinting'` (`claimsTargetThisApp`); sin `appId` solo pasa con `*` (admin global). Antes solo se verificaba firma y scopes. Responde 403.
- **API key revocada:** [authTokenController.ts](../../archive/legacy/backend/src/controllers/authTokenController.ts) responde 401 si `revoked`. Antes seguía emitiendo tokens.
- Pendiente: sembrar la app `3dprinting` en MySQL.

## Paso 7: proxy de Thingiverse (backend)

**Por qué proxy:** en JIR3D el token de Thingiverse iba dentro del bundle del navegador ([thunksThingiverse.js](../../archive/legacy/apps/3dprinting/_reference/jir3d/REACT/src/store/thunks/thunksThingiverse.js) lo concatenaba en la URL). Ahora solo lo conoce el backend y viaja por cabecera `Authorization`, nunca en la URL.

Capas: [thingiverseRoutes.ts](../../archive/legacy/apps/3dprinting/backend/src/routes/thingiverseRoutes.ts) → [thingiverseController.ts](../../archive/legacy/apps/3dprinting/backend/src/controllers/thingiverseController.ts) → [thingiverseService.ts](../../archive/legacy/apps/3dprinting/backend/src/services/thingiverseService.ts). Tipos de salida en [thingiverse.ts](../../archive/legacy/apps/3dprinting/backend/src/contracts/thingiverse.ts).

| Ruta | Scope | Notas |
|---|---|---|
| `GET /api/thingiverse/search/:term?page=&per_page=` | `read:models` | `per_page` 1–30 (por defecto 9, como JIR3D) |
| `GET /api/thingiverse/things/:id` | `read:models` | incluye descripción |

- **Normaliza:** solo devuelve `id, name, thumbnail, url, creator`; descarta el resto del JSON de Thingiverse.
- **Caché** en memoria 5 min por URL (evita agotar el límite de Thingiverse).
- **Errores:** entrada inválida → 400; 404 de Thingiverse → 404; caída/timeout (8 s)/otro error → 502.
- **Config:** `THINGIVERSE_API_URL`, `THINGIVERSE_APP_TOKEN`. El servicio se crea en el primer uso: sin token, el backend arranca pero `/api/thingiverse` da 500.
- **Scope nuevo:** `read:models` añadido a `user` y `editor` en `ROLE_SCOPES` ([authorizationService.ts](../../archive/legacy/backend/src/services/authorizationService.ts)) y su test.
- **Tests:** [thingiverse.test.ts](../../archive/legacy/apps/3dprinting/backend/src/tests/thingiverse.test.ts), con `fetch` falso (sin red): normalización, token por cabecera, caché y su expiración, validación, 404/502.
- **No probado** contra Thingiverse real (requiere tu token). Probar: `curl -H "Authorization: Bearer <jwt>" localhost:4100/api/thingiverse/search/benchy`.
