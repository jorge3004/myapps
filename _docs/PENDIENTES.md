# Lista de pendientes

> Cuando digas «revisa la lista de pendientes», este es el archivo. Actualizar al cerrar cada punto (mover a «Hecho» con fecha).
> Detalle técnico de lo implementado: [notas_3dprinting_implementacion.md](./notas/notas_3dprinting_implementacion.md). Plan y análisis: [notas_3dprinting.md](./notas/notas_3dprinting.md).

## Acciones tuyas (manuales)

- [ ] **Rotar credenciales expuestas** en el historial de JIR3D: Thingiverse (token, client id/secret), MySQL, AWS.
- [ ] **Ejecutar en MySQL** [20261030_seed_3dprinting_app.sql](../backend/migrations/20261030_seed_3dprinting_app.sql) (antes generar la API key y sustituir `@plugin_key`; instrucciones en el archivo).
- [ ] **Crear `apps/3dprinting/backend/.env`** con `THINGIVERSE_APP_TOKEN` real (ver `sample.env`).
- [ ] **Thingiverse da 403** (cabecera, `access_token` y sin token): el token del `.env` no es válido. Generar un App Token nuevo en thingiverse.com/apps, ponerlo en `THINGIVERSE_APP_TOKEN`, reiniciar y reintentar `curl .../api/thingiverse/search/benchy`. Si persiste: probar cabecera `User-Agent`.
- [ ] Commit y push de lo acumulado desde `1d49806`.
- [ ] (Opcional) Borrar el clon `~/JIR3D`.

## Pendientes de desarrollo (3dprinting)

- [ ] Frontend: pantalla de búsqueda Thingiverse (migrar desde `_reference/jir3d/REACT/.../thingiverse`), consumiendo `/api/thingiverse/*`.
- [ ] Repositorio MySQL para impresoras (hoy en memoria) y persistir temperaturas/progreso si se necesita histórico.
- [ ] Permisos por impresora (BD propia de 3dprinting).
- [ ] **Bloqueante del piloto:** Aislar la lista y el stream de impresoras por usuario y permisos; actualmente el stream envía todas las impresoras a lectores autorizados.
- [ ] **Bloqueante del piloto:** Mejorar la entrega de comandos: la cola en memoria conserva solo el último comando por impresora y lo elimina antes de confirmar su ejecución.
- [ ] **Bloqueante del piloto:** Cargar `.env` antes de evaluar la configuración del backend 3dprinting; `PRINTING_PORT` y la URL de Thingiverse pueden ignorar valores definidos solo en `.env`.
- [ ] Migrar más piezas desde `_reference/jir3d` (órdenes, subida de archivos, etc.), una por una y documentando.
- [ ] Probar el plugin en un OctoPrint real (hoy solo con OctoPrint simulado).
- [ ] Probar el frontend en navegador (solo `npm run build` verificado).
- [ ] Ejecutar `mypy` sobre el plugin (la máquina no tiene `pip`; config en `octoprint-plugin/mypy.ini`).

## Pendientes de plataforma

- [ ] Migrar `apps/catalog` al login central (hoy tiene su propio `verifyToken`, `JWT_SECRET` y tabla de usuarios).
- [ ] Valorar RS256 (las apps solo con clave pública) en vez de `JWT_SECRET` compartido.
- [ ] Extraer `hasScope` duplicado a `packages/`.
- [ ] Docker (aplazado; ver [notas_docker.md](./notas/notas_docker.md)).
- [ ] `npm test` del backend principal falla en Node 22 (usar `npx tsc -p . && node --test dist/tests/*.js`); arreglar el script.
- [ ] Opcional: `notas_testing.md` explicando cada test.

## Hecho

- 2026-10-30: contrato, CRUD, comandos, SSE, frontend, cliente Python, endurecimiento de auth (appId y keys revocadas), proxy Thingiverse (backend).
