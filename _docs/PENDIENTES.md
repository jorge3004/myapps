# Lista de pendientes

> Cuando digas «revisa la lista de pendientes», este es el archivo. Actualizar al cerrar cada punto (mover a «Hecho» con fecha).
> Detalle técnico de lo implementado: [notas_3dprinting_implementacion.md](./notas/notas_3dprinting_implementacion.md). Análisis histórico: [notas_3dprinting.md](./jir3d/archive/notas_3dprinting.md).

## Acciones tuyas (manuales)

- [ ] **Rotar credenciales expuestas** en el historial de JIR3D: Thingiverse (token, client id/secret), MySQL, AWS.
- [ ] **Ejecutar en MySQL** [20261030_seed_3dprinting_app.sql](../backend/migrations/20261030_seed_3dprinting_app.sql) (antes generar la API key y sustituir `@plugin_key`; instrucciones en el archivo).
- [ ] **Crear `apps/3dprinting/backend/.env`** con `THINGIVERSE_APP_TOKEN` real (ver `sample.env`).
- [ ] **Thingiverse da 403** (cabecera, `access_token` y sin token): el token del `.env` no es válido. Generar un App Token nuevo en thingiverse.com/apps, ponerlo en `THINGIVERSE_APP_TOKEN`, reiniciar y reintentar `curl .../api/thingiverse/search/benchy`. Si persiste: probar cabecera `User-Agent`.
- [ ] Investigar marcas similares a **Rivera Ideas** en Estados Unidos y México; la compra de `riveraideas.com` no confirma derechos de marca.
- [ ] Revisar los cambios de documentación actuales y acordar un checkpoint; hacer commit y push solo con aprobación.
- [ ] (Opcional) Borrar el clon `~/JIR3D`.

## Pendientes de desarrollo (3dprinting)

- [ ] **Versión futura:** Permitir que administradores autorizados creen configuraciones reutilizables personalizadas de permisos; fuera del alcance del piloto.
- [ ] **Versión futura:** Validar automáticamente los metadatos de cada trabajo contra la configuración y capacidades registradas de cada impresora, incluyendo material y límites de temperatura; definir el comportamiento para datos desconocidos o incompatibles y ampliar el soporte a más perfiles/slicers. Evaluar ABS solo como perfil/datos de prueba de compatibilidad; no autorizar impresiones de ABS en el piloto.
- [ ] **Versión futura:** Evaluar OCR de fotos de etiquetas de filamento para completar automáticamente los datos del material, después de validar el flujo piloto de foto y selección desde catálogo. Mantener confirmación y revisión del Operador para lecturas inciertas.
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

- [ ] Diseñar y verificar los ambientes de desarrollo, prueba y producción y el selector con permiso explícito, separación de datos y efectos, y acceso independiente a cada destino; evaluar subdominios y creación de ambientes.
- [ ] Definir y verificar la configuración de `riveraideas.com` y el subdominio propuesto `jir3d.riveraideas.com`, incluidos DNS, HTTPS, direcciones de despliegue y correo.
- [ ] Decidir el alcance de la interfaz de administración para el piloto; ver las decisiones abiertas del [PRD de plataforma](./platform/03-pilot-prd.md).
- [ ] Verificar y completar la auditoría de cambios de permisos conforme a los requisitos acordados; la implementación actual requiere evaluación.
- [ ] **Bloqueante del piloto:** Proteger el endpoint de auditoría y verificar que solo personas autorizadas puedan consultar sus registros; la ruta actual no exige autenticación.
- [ ] **Bloqueante del piloto:** Evitar que los listados de aplicaciones y de aplicaciones de un usuario expongan valores de API keys; verificar los controles de acceso y la protección de credenciales. Ambas rutas actuales pueden devolver keys a usuarios autenticados.
- [ ] **Bloqueante del piloto:** Exigir un secreto de firma seguro para el backend central y verificar que no arranque con un valor predeterminado conocido cuando falta la configuración.
- [ ] **Bloqueante del piloto:** Verificar y hacer cumplir los límites de autoridad al crear usuarios y asignar roles o permisos, conforme al PRD; la ruta actual acepta valores de rol y scopes y requiere evaluar sus controles.
- [ ] Verificar autenticación y acceso a aplicaciones, incluidos la asignación y retirada de acceso y el inicio de sesión posterior, según el PRD de plataforma.
- [ ] Migrar `apps/catalog` al login central (hoy tiene su propio `verifyToken`, `JWT_SECRET` y tabla de usuarios).
- [ ] Valorar RS256 (las apps solo con clave pública) en vez de `JWT_SECRET` compartido.
- [ ] Extraer `hasScope` duplicado a `packages/`.
- [ ] Docker (aplazado; ver [notas_docker.md](./notas/notas_docker.md)).
- [ ] `npm test` del backend principal falla en Node 22 (usar `npx tsc -p . && node --test dist/tests/*.js`); arreglar el script.
- [ ] Opcional: `notas_testing.md` explicando cada test.

## Hecho

- 2026-10-30: contrato, CRUD, comandos, SSE, frontend, cliente Python, endurecimiento de auth (appId y keys revocadas), proxy Thingiverse (backend).
