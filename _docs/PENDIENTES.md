# Lista de pendientes

> Cuando digas «revisa la lista de pendientes», este es el archivo. Actualizar al cerrar cada punto (mover a «Hecho» con fecha).
> Detalle técnico de lo implementado: [notas_3dprinting_implementacion.md](./notas/notas_3dprinting_implementacion.md). Análisis histórico: [notas_3dprinting.md](./jir3d/archive/notas_3dprinting.md).

> El código anterior está en [archive/legacy](../archive/README.md). Las referencias, rutas y comandos de la implementación anterior en esta lista son históricos y deben revisarse antes de usarse; los requisitos y bloqueantes siguen pendientes para la nueva implementación.

## Seguimiento de próximos hitos

Estos hitos agrupan el trabajo restante; los detalles y bloqueantes existentes siguen pendientes en las secciones siguientes y en los PRD. Completar uno no implica que el piloto esté listo.

- [ ] **Inicio de sesión de plataforma.** La pantalla inicial en inglés y español sigue el diseño de Stitch; la entrada de credenciales, el inicio de sesión y la recuperación están deshabilitados hasta implementar los servicios seguros. Completar la integración, los estados de error y las pruebas de accesibilidad y flujos completos.
- [ ] **Temas claro y oscuro.** Incorporar ambos temas en la plataforma y JIR3D durante el piloto, siguiendo por defecto el dispositivo y permitiendo elegir manualmente. Guardar la preferencia por navegador y sitio; diseñar la sincronización por cuenta y considerar una acción para volver a seguir el dispositivo más adelante. Ver PL-59 del [PRD de plataforma](./platform/03-pilot-prd.md).
  - En curso: la plataforma y la base inicial de JIR3D comparten la implementación de la preferencia local y el control de tema; la preferencia se guarda por sitio. JIR3D aún es una base inicial, no la aplicación completa ni la demo; aplicar y verificar ambos temas en las pantallas futuras.
- [ ] **Primero: registro, invitaciones, verificación de correo y estado vacío.** Se acordó permitir registro independiente e invitaciones sin acceso protegido automático. Tras el registro independiente se intentará enviar el correo de verificación automáticamente, con respuesta neutral antes de comprobar la titularidad o acceso a la cuenta y opción de reenvío; mostrar el estado específico de entrega solo cuando sea seguro. Cada enlace es de un solo uso y vence a las 24 horas. Abrir el enlace muestra una página de confirmación sin verificar ni iniciar sesión automáticamente. Los enlaces anteriores no vencidos siguen válidos hasta completar la verificación y se espera al menos 60 segundos entre solicitudes de reenvío. Un usuario autenticado puede corregir su dirección no verificada; se invalidan los enlaces anteriores. Definir protección adicional contra abuso, duplicados, fallos y recuperación sin acceso al correo; distinguir la verificación pendiente del estado sin aplicaciones y revisar los diseños de Stitch en escritorio/móvil e inglés/español.
  - En curso: [modelo local de verificación con buzón simulado](../apps/platform/backend/README.md#simulated-verification-inbox) y [modelo simulado de configuración inicial](../apps/platform/backend/README.md#simulated-initial-password-setup), con pruebas; no aceptan contraseñas ni están conectados a cuentas de identidad, API, MySQL o correo real. La verificación espera 60 segundos tras el envío inicial y entre reenvíos; definir protección adicional. Diseñar y verificar el paso atómico, persistencia transaccional, integración y aislamiento antes de usarlo con usuarios reales.
  - En curso: [recorrido local de registro](../apps/platform/backend/README.md#local-registration-walkthrough) con pantallas simuladas, buzón de prueba y controles de tiempo. No sustituye la autenticación real, el reinicio de cuentas persistentes o el diagrama completo pendiente.
  - Para revisión: [registro local y etapa posterior de verificación](./platform/04-pilot-technical-requirements.md#follow-on-verification-slice-proposal-for-review), orientados a evolucionar con la aplicación. Usan memoria y un buzón protegido con enlaces simulados; permiten confirmación, recuperación y configuración simulada con datos ficticios predefinidos, pero no usuarios ni contraseñas reales. No se guarda ni se comprueba una contraseña real. Consultar las [instrucciones de ejecución](../apps/platform/backend/README.md#local-registration-slice).
  - Antes de permitir contraseñas de usuarios reales, implementar y verificar la comprobación de contraseñas comunes o comprometidas. Su implementación se pospone mientras se evalúan fuentes, capacidad y mantenimiento; aún no se ha elegido una solución. Ver la [propuesta técnica](./platform/04-pilot-technical-requirements.md#initial-setup-password-and-mysql-transaction-proposal).
  - En curso: [borrador OpenAPI](../apps/platform/backend/api/openapi.draft.json) con registro, reenvío, confirmación y recuperación implementados solo para datos sintéticos locales. El registro de producción deberá responder neutralmente ante duplicados sin modificar la cuenta existente. Para registro independiente nuevo, proporcionar el nombre y elegir la contraseña después de confirmar el correo, con un permiso de contraseña limitado de 15 minutos, y luego iniciar sesión por separado. Si se interrumpe, solicitar un nuevo correo con respuesta neutral. Si se escribió mal el correo antes de iniciar sesión, comenzar otro registro sin modificar ni borrar el anterior. Diseñar y verificar transacciones persistentes, seguridad del navegador, recopilación de nombre, recuperación y concurrencia, caducidad de registros pendientes, tratamiento de cuentas no verificadas existentes e invitaciones y corrección; comprobar importación y pruebas de API de producción.
- [ ] **Sincronización de OpenAPI e Insomnia.** Por ahora se eligió importar manualmente el borrador OpenAPI y revisar las solicitudes, conservando las personalizadas; la importación puede duplicar solicitudes y no garantiza que coincidan con el backend. En pruebas locales, Insomnia 13.5.0 eliminó requisitos de seguridad del spec guardado y una actualización Git produjo conflictos. Antes de automatizar, resolver y verificar la conservación del contrato, la actualización de solicitudes generadas, los conflictos y la protección de secretos; no asumir que Git Sync actualiza las solicitudes automáticamente.
- [ ] **Demo de JIR3D para posibles usuarios.** Se acordó una demo interactiva sin cuenta, correo ni contraseña mientras esté habilitada, con impresora simulada y activación/desactivación reservada al propietario; al desactivarla terminan las demos activas con un mensaje claro. Ver PR-36 del [PRD de JIR3D](./jir3d/03-pilot-prd.md). Definir identificación segura y recuperación del propietario, opciones futuras con contraseña o cuenta y límites; implementar y verificar el aislamiento antes de compartirla.
- [ ] **Estadísticas de visitas y uso.** Definir qué visitas, inicios de sesión e interacciones medir; distinguir la demo, las aplicaciones y el portal. Decidir acceso autorizado y alcance de los datos, privacidad, consentimiento cuando corresponda, retención y protección; coordinar con la supervisión operativa existente.
- [ ] **Plan de implementación de identidad y acceso compartidos.** Revisar el primer corte local y las pruebas propuestos en los [requisitos técnicos](./platform/04-pilot-technical-requirements.md#6-identity-and-access-foundation-design-draft); completar el diseño de sesión, aviso de vencimiento, configuración inicial e integración temprana de JIR3D antes del piloto.
  - En curso: [modelo local de sesiones y acceso](../apps/platform/backend/README.md) con cuentas simuladas y pruebas; no autentica personas, no expone API y no es infraestructura de producción.
  - En curso: [ejemplo local de acceso a JIR3D](../apps/jir3d/backend/README.md) que consulta el modelo de plataforma en proceso. El frontend de JIR3D puede mostrar el resultado mediante controles de prueba locales separados para comprobar y retirar un permiso simulado. No implementa autenticación real, transporte entre servicios de producción ni permisos de impresora; el diseño y la integración completos siguen pendientes.
- [ ] **Diagrama de flujos de identidad.** Crear y mantener un diagrama visual reutilizable de registro, verificación de correo, configuración inicial de contraseña, inicio y cierre de sesión, expiración, MFA y recuperación o cambio de contraseña. Incluir plazos, reenvíos, decisiones y errores; distinguir reglas acordadas de decisiones pendientes y mantenerlo alineado con los PRD y requisitos técnicos.
- [ ] **Decisiones de plataforma.** Resolver progresivamente permisos y delegación, alcance de administración, recuperación, acceso entre ambientes y privacidad y retención de la última página visitada; consultar las decisiones abiertas del PRD.
- [ ] **Implementación y verificación de plataforma.** Implementar y comprobar identidad, autorización, MFA de administración, recuperación, navegación segura y aislamiento de ambientes; atender los bloqueantes de seguridad listados abajo.
- [ ] **Reinicio seguro de cuentas de prueba.** Diseñar e implementar un buzón simulado y el reinicio explícito de cuentas sintéticas designadas para repetir registro y recuperación sin enviar correos reales. Aislar desarrollo y prueba de producción; definir autorización, confirmación, datos relacionados, fallos y pruebas de rechazo. La eliminación de cuentas de producción sigue siendo una decisión separada.
- [ ] **JIR3D y preparación del piloto.** Completar los flujos y permisos acordados, aislamiento y revocación por impresora, entrega confiable de comandos y pruebas simuladas y supervisadas con impresora real. Definir capacitación y seguridad; consultar el [PRD de JIR3D](./jir3d/03-pilot-prd.md).
- [ ] **Operación y despliegue.** Definir y verificar dominios, HTTPS, correo, despliegue, respaldos y restauración, monitoreo y recuperación según los requisitos técnicos. Rotar las credenciales expuestas antes del despliegue.
- [ ] **Revisión final de preparación.** Verificar los criterios de aceptación y listas de preparación de ambos PRD, accesibilidad y flujos completos antes de autorizar el piloto.

## Acciones tuyas (manuales)

- [ ] **Rotar credenciales expuestas** en el historial de JIR3D: Thingiverse (token, client id/secret), MySQL, AWS.
- [ ] **Revisar el seed histórico** [20261030_seed_3dprinting_app.sql](../archive/legacy/backend/migrations/20261030_seed_3dprinting_app.sql) al diseñar la nueva base de datos; no ejecutarlo sin una revisión y aprobación.
- [ ] **Definir la configuración de Thingiverse** para la nueva aplicación; no reutilizar automáticamente el `.env` de la implementación archivada.
- [ ] **Investigar el 403 histórico de Thingiverse** antes de integrar el servicio nuevo; comprobar la configuración y las credenciales de forma segura.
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

- 2026-12-04: corregidas y verificadas en Insomnia 13.5.0 las cuatro advertencias del borrador OpenAPI (etiquetas de operaciones y contacto).
- 2026-10-30: contrato, CRUD, comandos, SSE, frontend, cliente Python, endurecimiento de auth (appId y keys revocadas), proxy Thingiverse (backend).
