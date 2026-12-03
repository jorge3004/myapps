# Notas SQL (Resumen Teorico)

## Arranque rapido

### Mapa de terminos relacionados

| Termino | Se relaciona con | Nota corta | Ver |
|---|---|---|---|
| `DDL` | `DCA` | cambia estructura | [DDL vs DML](#ddl-vs-dml-version-limpia) |
| `DML` | `CRUD`, `IUD` | cambia filas | [DDL vs DML](#ddl-vs-dml-version-limpia) |
| `DQL` | `SELECT` | solo consulta | [DDL vs DML](#ddl-vs-dml-version-limpia) |
| `DCA` | `DDL` | mnemotecnia de `DROP/CREATE/ALTER` | [DDL vs DML](#ddl-vs-dml-version-limpia) |
| `CRUD` | `DML`, `DQL` | `Create/Read/Update/Delete` | [DDL vs DML](#ddl-vs-dml-version-limpia) |
| `IUD` | `DML` | `INSERT/UPDATE/DELETE` | [DDL vs DML](#ddl-vs-dml-version-limpia) |
| `TRUNCATE` | `DDL` | vacia tabla rapido | [TRUNCATE vs DELETE](#truncate-vs-delete-sin-where-mysql) |
| `DELETE` | `DML` | borra filas (con WHERE) | [TRUNCATE vs DELETE](#truncate-vs-delete-sin-where-mysql) |

### Checklist operativo (1 minuto)

- Antes de `UPDATE` o `DELETE`, corre primero un `SELECT` con el mismo `WHERE`.
- Si hay relaciones, piensa en orden: hijas -> padre.
- Para joins, usa `LEFT JOIN` cuando quieras conservar toda la tabla izquierda.
- En MySQL, asume que DDL puede confirmar cambios implicita e inmediatamente.
- En passwords, nunca "recuperar" texto plano: comparar hash o resetear password.

Nota:

- En material formal, `SELECT` suele tratarse como `DQL`.
- En practica diaria, muchos equipos lo agrupan junto a DML por simplicidad.

## Tabla de contenido

1. [Arranque rapido](#arranque-rapido)
2. [DDL vs DML (version limpia)](#ddl-vs-dml-version-limpia)
3. [Tablas relacionadas: idea base](#tablas-relacionadas-idea-base)
4. [Tipos de JOIN (resumen practico)](#tipos-de-join-resumen-practico)
5. [Borrar datos cuando hay dependencias](#borrar-datos-cuando-hay-dependencias)
6. [Borrado automatico de filas: ON DELETE CASCADE](#borrado-automatico-de-filas-on-delete-cascade)
7. [Borrar tablas relacionadas (DROP TABLE)](#borrar-tablas-relacionadas-drop-table)
8. [Errores tipicos de foreign keys](#errores-tipicos-de-foreign-keys)
9. [SHOW vs SELECT](#show-vs-select)
10. [SHOW COLUMNS: Field, LIKE y WHERE](#show-columns-field-like-y-where)
11. [JSON en MySQL vs JavaScript](#json-en-mysql-vs-javascript)
12. [Estrictez de columna JSON](#estrictez-de-columna-json)
13. [Transacciones en Seeds (resumen)](#transacciones-en-seeds-resumen)
14. [ON DUPLICATE KEY UPDATE (resumen)](#on-duplicate-key-update-resumen)
15. [Migracion Mixta (DDL + DML)](#migracion-mixta-ddl--dml)
16. [Seguridad operativa en produccion (DB)](#seguridad-operativa-en-produccion-db)
17. [Passwords y recuperacion (bcrypt)](#passwords-y-recuperacion-bcrypt)

## DDL vs DML (version limpia)

Resumen rapido:

- `DDL` define o cambia estructura (schema).
- `DML` inserta, modifica o elimina filas.
- En MySQL, la mayoria de `DDL` hace commit implicito.

### Tabla compacta (checkmarks)

Leyenda:

- `✅` = si
- `❌` = no

| SQL | DDL | DML | Commit impl.* | Impacto |
|---|---|---|---|---|
| `CREATE TABLE` | ✅ | ❌ | ✅ | estructura |
| `ALTER TABLE` | ✅ | ❌ | ✅ | estructura |
| `DROP TABLE` | ✅ | ❌ | ✅ | estructura |
| `TRUNCATE TABLE` | ✅ | ❌ | ✅ | filas (via DDL) |
| `CREATE INDEX` | ✅ | ❌ | ✅ | estructura |
| `DROP INDEX` | ✅ | ❌ | ✅ | estructura |
| `INSERT` | ❌ | ✅ | ❌ | filas |
| `UPDATE` | ❌ | ✅ | ❌ | filas |
| `DELETE` | ❌ | ✅ | ❌ | filas |
| `SELECT` | ❌ | ❌** | ❌ | consulta |
| `SHOW` | ❌ | ❌ | ❌ | metadatos |
| `START TRANSACTION` | ❌ | ❌ | ❌ | control |
| `COMMIT` | ❌ | ❌ | n/a | control |
| `ROLLBACK` | ❌ | ❌ | n/a | control |

\* En MySQL, el DDL suele hacer commit implicito antes y despues del statement.

\** En material formal, `SELECT` suele clasificarse como DQL.

### Diferencias clave

- Proposito: `DDL` cambia objetos; `DML` cambia datos.
- Alcance: `DDL` afecta schema; `DML` afecta filas.
- Transacciones: `DML` se beneficia mas de `ROLLBACK`; `DDL` en MySQL suele confirmar implicitamente.
- Frecuencia: `DDL` es menos frecuente; `DML` es operacion diaria.

### TRUNCATE vs DELETE sin WHERE (MySQL)

Ambos pueden vaciar una tabla, pero no son equivalentes:

| Comando | Tipo | Rapidez | Rollback | Trigger DELETE | AUTO_INCREMENT |
|---|---|---|---|---|---|
| `DELETE FROM tabla;` | DML | menor en tablas grandes | posible en transaccion abierta | si aplica | conserva contador |
| `TRUNCATE TABLE tabla;` | DDL | normalmente mayor | normalmente no (commit impl.) | no | reinicia contador |

Notas MySQL practicas:

- `TRUNCATE` puede estar bloqueado si hay foreign keys que referencian la tabla.
- `TRUNCATE` se parece mas a "recrear rapido" que a un `DELETE` fila por fila.

Regla de uso:

- usa `DELETE` cuando necesitas control transaccional fino o logica por fila.
- usa `TRUNCATE` cuando quieres limpieza rapida total y aceptas su comportamiento DDL.

## Tablas relacionadas: idea base

- Una tabla puede depender de otra usando una clave foranea (`FOREIGN KEY`).
- La tabla referenciada suele llamarse padre.
- La tabla que guarda la referencia suele llamarse hija.
- La relacion existe en el schema aunque no uses `JOIN`.
- `JOIN` no crea relaciones; solo permite consultarlas juntas.

Ejemplo de este repo:

- `users` es padre de `user_apps`
- `apps` es padre de `user_apps`
- `apps` es padre de `api_keys`
- `user_apps` es tabla puente entre `users` y `apps`

Lectura mental rapida:

- `users`: quien es el usuario
- `apps`: cual es la aplicacion
- `user_apps`: que usuario tiene acceso a que app y con que rol

Ejemplo de `JOIN`:

```sql
SELECT
  u.username,
  a.name,
  ua.role
FROM user_apps ua
JOIN users u ON u.id = ua.user_id
JOIN apps a ON a.id = ua.app_id;
```

Eso no crea nada nuevo; solo muestra la relacion ya definida por las foreign keys.

## Many-to-many y variantes

Relacion 1 a 1 (one-to-one):

- Un registro de A se relaciona con un solo registro de B.
- Un registro de B se relaciona con un solo registro de A.
- Implementacion comun: FK unica (`UNIQUE`) en una de las tablas.

Relacion 1 a muchos (one-to-many):

- Un registro padre se relaciona con muchos registros hijos.
- Cada hijo pertenece a un solo padre.
- Implementacion comun: FK en la tabla hija.

Relacion muchos a muchos (many-to-many):

- Un registro de A puede relacionarse con muchos de B.
- Un registro de B puede relacionarse con muchos de A.
- Implementacion comun: tabla puente con dos FK.

Ejemplo de este repo:

- `users` <-> `apps` se modela con `user_apps`.
- `user_apps.user_id` referencia `users.id`.
- `user_apps.app_id` referencia `apps.id`.
- `PRIMARY KEY (user_id, app_id)` evita duplicar la misma relacion usuario-app.

Variantes comunes en many-to-many:

- Tabla puente pura:
  - solo contiene las dos FK (y a veces timestamps).
- Tabla puente con atributos:
  - ademas de FK, guarda datos de la relacion (ejemplo: `role`, `granted_at`, `status`).
  - en este repo, `user_apps.role` ya es un atributo de relacion.
- PK compuesta en puente:
  - `PRIMARY KEY (fk_a, fk_b)`.
  - ventaja: mantiene unicidad natural de la relacion.
- PK surrogate + UNIQUE:
  - agregar `id` propio a la tabla puente.
  - mantener `UNIQUE (fk_a, fk_b)` para no perder unicidad de negocio.
  - util cuando otras tablas deben referenciar una fila concreta del puente.

Regla practica de diseno:

- Si la tabla puente solo representa la relacion, PK compuesta suele ser una opcion muy buena.
- Si la relacion crecera con mas logica o referencias externas, puede convenir `id` propio + `UNIQUE` compuesto.

## Tipos de JOIN (resumen practico)

- `JOIN` e `INNER JOIN` son equivalentes en MySQL.
- `INNER JOIN` devuelve solo filas con match en ambas tablas.
- `LEFT JOIN` devuelve todas las filas de la tabla izquierda aunque no tengan match.
- `RIGHT JOIN` devuelve todas las filas de la tabla derecha aunque no tengan match.
- En la practica, muchos equipos usan mas `LEFT JOIN` que `RIGHT JOIN` porque suele ser mas legible.

Ejemplo INNER JOIN (solo usuarios que si tienen app asignada):

```sql
SELECT u.username, a.name, ua.role
FROM users u
INNER JOIN user_apps ua ON ua.user_id = u.id
INNER JOIN apps a ON a.id = ua.app_id;
```

Ejemplo LEFT JOIN (incluye usuarios sin apps):

```sql
SELECT u.username, ua.app_id, ua.role
FROM users u
LEFT JOIN user_apps ua ON ua.user_id = u.id;
```

Si un usuario no tiene filas en `user_apps`, en columnas de `ua.*` veras `NULL`.

Ejemplo RIGHT JOIN (equivalente logico invirtiendo el orden del LEFT):

```sql
SELECT u.username, ua.app_id, ua.role
FROM user_apps ua
RIGHT JOIN users u ON ua.user_id = u.id;
```

Regla practica:

- Si dudas entre `LEFT` y `RIGHT`, escribe el query con `LEFT JOIN` y pon como tabla izquierda la que quieras conservar completa.

### Comparacion visual rapida (con tus datos seed)

Contexto del seed actual:

- `users`: `jorge`, `editor`, `user`
- `user_apps`: los 3 usuarios tienen al menos una app asignada

Si ejecutas los ejemplos anteriores, el resultado esperado seria:

| Tipo | Que conserva | Filas esperadas con seed actual |
|---|---|---|
| `INNER JOIN` | solo filas con match en ambas tablas | 4 |
| `LEFT JOIN` (`users` a la izquierda) | todos los usuarios, tengan o no app | 4 (hoy) |
| `RIGHT JOIN` (`users` a la derecha) | todos los usuarios, tengan o no app | 4 (hoy) |

Nota importante:

- Hoy `INNER`, `LEFT` y `RIGHT` te devuelven el mismo conteo porque todos los usuarios tienen al menos una relacion en `user_apps`.
- Si agregas un usuario sin filas en `user_apps`, `INNER` lo excluye, pero `LEFT/RIGHT` lo muestran con `NULL` en columnas de `ua.*`.

### Alias en SQL (u, a, ua): que significan

En SQL puedes poner un alias corto a una tabla para escribir menos y leer mas facil.

Ejemplo:

```sql
FROM users u
```

Significa:

- tabla real: `users`
- alias temporal dentro de ese query: `u`

Con eso, en lugar de escribir `users.username`, escribes `u.username`.

No son variables ni columnas nuevas. Son solo apodos temporales para ese query.

Ejemplo completo:

```sql
SELECT u.username, a.name, ua.role
FROM users u
INNER JOIN user_apps ua ON ua.user_id = u.id
INNER JOIN apps a ON a.id = ua.app_id;
```

Lectura linea por linea:

1) `FROM users u`

- arranca desde la tabla `users`
- en este query la llamaremos `u`

2) `INNER JOIN user_apps ua ON ua.user_id = u.id`

- une la tabla puente `user_apps` (alias `ua`)
- condicion de union: el `user_id` de `ua` debe coincidir con el `id` de `u`
- como es `INNER JOIN`, si no hay coincidencia, esa fila no aparece

3) `INNER JOIN apps a ON a.id = ua.app_id`

- une la tabla `apps` (alias `a`)
- condicion: el `id` de `apps` debe coincidir con `app_id` de `ua`

4) `SELECT u.username, a.name, ua.role`

- de la tabla `users` (alias `u`) trae `username`
- de la tabla `apps` (alias `a`) trae `name`
- de la tabla puente `user_apps` (alias `ua`) trae `role`

Traduccion mental rapida del resultado:

- que usuario (`u.username`)
- en que app (`a.name`)
- con que rol (`ua.role`)

Sin alias, el mismo query se veria asi (mas largo):

```sql
SELECT users.username, apps.name, user_apps.role
FROM users
INNER JOIN user_apps ON user_apps.user_id = users.id
INNER JOIN apps ON apps.id = user_apps.app_id;
```

Regla practica:

- usa alias cortos y consistentes (`u`, `a`, `ua`) cuando el query tiene joins.
- si el query es muy corto, tambien puedes escribir nombres completos.

### LEFT JOIN a detalle (con NULL)

Objetivo:

- ver como `LEFT JOIN` conserva todas las filas de la tabla izquierda
- entender por que aparecen `NULL` cuando no existe relacion en la tabla derecha

Query base:

```sql
SELECT
  u.id,
  u.username,
  ua.app_id,
  ua.role
FROM users u
LEFT JOIN user_apps ua ON ua.user_id = u.id
ORDER BY u.username, ua.app_id;
```

Como se lee:

1. tabla izquierda: `users u`
2. intenta encontrar match en `user_apps ua` por `ua.user_id = u.id`
3. si encuentra match, muestra datos de `ua`
4. si NO encuentra match, igual muestra la fila de `u` y pone `NULL` en columnas de `ua`

Mini laboratorio (seguro):

```sql
-- 1) Crear usuario sin apps asignadas
INSERT INTO users (id, username, email, password_hash, role, scopes, revoked_scopes)
VALUES ('left_demo_01', 'leftdemo', 'leftdemo@example.com', '$2b$10$2G0kHBfFZn9b12KScl2O6uVgoa6e7nEfmjKeNW20mX93STr141kpC', 'user', JSON_ARRAY(), JSON_ARRAY());

-- 2) INNER JOIN: este usuario NO aparece (no tiene match en user_apps)
SELECT u.username, ua.app_id, ua.role
FROM users u
INNER JOIN user_apps ua ON ua.user_id = u.id
WHERE u.id = 'left_demo_01';

-- 3) LEFT JOIN: este usuario SI aparece, con ua.app_id y ua.role en NULL
SELECT u.username, ua.app_id, ua.role
FROM users u
LEFT JOIN user_apps ua ON ua.user_id = u.id
WHERE u.id = 'left_demo_01';

-- 4) Limpiar prueba
DELETE FROM users WHERE id = 'left_demo_01';
```

Resultado esperado:

- `INNER JOIN` devuelve 0 filas para `left_demo_01`
- `LEFT JOIN` devuelve 1 fila para `left_demo_01` con `NULL` en columnas de `ua.*`

## Borrar datos cuando hay dependencias

- Si una fila padre esta siendo usada por filas hijas, MySQL normalmente no te dejara borrarla.
- Primero borras las filas hijas, luego la fila padre.
- Esto lo valida MySQL a nivel base de datos si existe una `FOREIGN KEY`.
- El backend puede agregar validaciones propias, pero no reemplaza la validacion de MySQL.

Ejemplo:

```sql
DELETE FROM user_apps WHERE user_id = 'f1a2b3c4d5e6f703';
DELETE FROM users WHERE id = 'f1a2b3c4d5e6f703';
```

Antes de borrar, puedes inspeccionar la relacion:

```sql
SELECT u.username, ua.app_id, ua.role
FROM users u
LEFT JOIN user_apps ua ON ua.user_id = u.id
WHERE u.id = 'f1a2b3c4d5e6f703';
```

## Borrado automatico de filas: ON DELETE CASCADE

- MySQL puede borrar filas hijas automaticamente si la foreign key fue creada con `ON DELETE CASCADE`.
- Eso evita tener que hacer dos `DELETE` manuales.
- Es una regla del schema en MySQL, no una regla del backend.

Ejemplo conceptual:

```sql
FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
```

Si esa regla existe:

- borras una fila en `users`
- MySQL borra automaticamente sus filas relacionadas en `user_apps`

Precaucion:

- `ON DELETE CASCADE` sirve para `DELETE` de datos.
- No significa que puedas hacer `DROP TABLE` en cualquier orden.

## Borrar tablas relacionadas (DROP TABLE)

- Para borrar tablas enteras, normalmente debes borrar primero las hijas y luego las padres.
- En este repo: primero `user_apps` y `api_keys`, despues `users` y `apps`.
- Esto es porque las hijas contienen foreign keys hacia las padres.

Ejemplo:

```sql
DROP TABLE IF EXISTS user_apps;
DROP TABLE IF EXISTS api_keys;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS apps;
```

Si intentas borrar primero la tabla padre, MySQL puede rechazarlo por integridad referencial.

Alternativa tecnica que existe pero debe usarse con cuidado:

```sql
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE users;
DROP TABLE user_apps;
SET FOREIGN_KEY_CHECKS = 1;
```

Eso desactiva validaciones temporalmente, pero en desarrollo solo debe usarse sabiendo exactamente lo que haces. Para aprender y para scripts claros, conviene respetar el orden correcto en lugar de desactivar checks.

## Errores tipicos de foreign keys

- Error tipico al borrar una fila padre:

```text
Cannot delete or update a parent row: a foreign key constraint fails
```

Significa:

- estas intentando borrar o cambiar una fila padre
- pero una tabla hija todavia la referencia

Que revisar primero:

- que tabla hija apunta a esa fila
- si primero debes borrar o actualizar las filas hijas
- si la foreign key tiene o no `ON DELETE CASCADE`

Ejemplo mental:

- quieres borrar un `users.id`
- pero `user_apps.user_id` todavia lo usa
- entonces MySQL bloquea el `DELETE`

Error tipico al borrar tablas en mal orden:

```text
Cannot drop table 'users' referenced by a foreign key constraint
```

Significa:

- intentaste hacer `DROP TABLE` sobre una tabla padre
- pero todavia existe una tabla hija con foreign key hacia ella

Que revisar primero:

- el orden de tus `DROP TABLE`
- si debes borrar antes `user_apps` o `api_keys`
- si estas desactivando `FOREIGN_KEY_CHECKS` sin necesidad

Regla practica:

- para `DELETE` de datos: piensa en filas hijas y filas padre
- para `DROP TABLE`: piensa en tablas hijas y tablas padre

## SHOW vs SELECT

- `SHOW`: inspecciona metadatos/estructura.
- `SELECT`: consulta datos o evalua expresiones.

Ejemplo:

```sql
SHOW COLUMNS FROM users;
SHOW CREATE TABLE users;
SELECT id, username FROM users LIMIT 5;
SELECT JSON_ARRAY('a', 'b');
```

## SHOW COLUMNS: Field, LIKE y WHERE

- `Field` es columna del resultado de `SHOW COLUMNS`, no columna fisica de `users`.
- `SHOW COLUMNS FROM users LIKE 'revoked_scopes';` filtra por nombre de columna (`Field`).
- `SHOW COLUMNS FROM users WHERE Field LIKE '%scope%';` tambien filtra por `Field`.
- Si quieres filtrar por tipo:

```sql
SHOW COLUMNS FROM users WHERE Type LIKE 'json%';
```

## Como ver constraints de una tabla (MySQL)

Objetivo:

- saber si una tabla tiene `CHECK`, `PRIMARY KEY`, `FOREIGN KEY`, `UNIQUE`.
- saber que columnas participan en cada constraint.

Metodo rapido (recomendado):

```sql
SHOW CREATE TABLE users;
```

Ese comando muestra el `CREATE TABLE` completo, incluyendo constraints definidos.

Metodo con `INFORMATION_SCHEMA`:

1. Ver constraints de la tabla

```sql
SELECT
  tc.CONSTRAINT_NAME,
  tc.CONSTRAINT_TYPE,
  tc.TABLE_NAME
FROM information_schema.TABLE_CONSTRAINTS tc
WHERE tc.TABLE_SCHEMA = DATABASE()
  AND tc.TABLE_NAME = 'users'
ORDER BY tc.CONSTRAINT_TYPE, tc.CONSTRAINT_NAME;
```

2. Ver columnas asociadas a cada constraint

```sql
SELECT
  kcu.CONSTRAINT_NAME,
  kcu.TABLE_NAME,
  kcu.COLUMN_NAME,
  kcu.ORDINAL_POSITION
FROM information_schema.KEY_COLUMN_USAGE kcu
WHERE kcu.TABLE_SCHEMA = DATABASE()
  AND kcu.TABLE_NAME = 'users'
ORDER BY kcu.CONSTRAINT_NAME, kcu.ORDINAL_POSITION;
```

3. Ver solo CHECK constraints

```sql
SELECT
  cc.CONSTRAINT_NAME,
  cc.CHECK_CLAUSE
FROM information_schema.CHECK_CONSTRAINTS cc
JOIN information_schema.TABLE_CONSTRAINTS tc
  ON tc.CONSTRAINT_SCHEMA = cc.CONSTRAINT_SCHEMA
 AND tc.CONSTRAINT_NAME = cc.CONSTRAINT_NAME
WHERE tc.TABLE_SCHEMA = DATABASE()
  AND tc.TABLE_NAME = 'users'
  AND tc.CONSTRAINT_TYPE = 'CHECK';
```

Notas practicas:

- `INFORMATION_SCHEMA` es mas util para reportes/automatizacion.
- `SHOW CREATE TABLE` es mejor para inspeccion humana rapida.
- Si no ves `CHECK`, revisa version/engine de MySQL porque el soporte puede variar segun version.

## JSON en MySQL vs JavaScript

- `JSON` en MySQL es tipo de columna (contenedor).
- `JSON_ARRAY()` construye un valor JSON tipo arreglo.
- `JSON_OBJECT()` construye un valor JSON tipo objeto.

Comparacion rapida:

- JS objeto `{ a: 1 }` <-> JSON objeto en MySQL.
- JS arreglo `["x", "y"]` <-> JSON arreglo en MySQL.

Ejemplos:

```sql
SELECT JSON_ARRAY(
  JSON_OBJECT('appId','catalog','role','admin'),
  JSON_OBJECT('appId','billing','role','user')
);

UPDATE users
SET revoked_scopes = JSON_ARRAY('catalog:read:users', 'catalog:write:users')
WHERE id = 'u1';
```

Nota: con `SELECT` solo visualizas/evaluas; con `UPDATE/INSERT` persistes.

## Estrictez de columna JSON

Recomendacion practica para este proyecto:

- Base suficiente: `JSON NOT NULL` + default `[]` + validacion en backend.
- Usa `CHECK` solo si quieres forzar forma fija (solo arreglo o solo objeto).

Opcional (forzar arreglo):

```sql
ALTER TABLE users
  ADD CONSTRAINT chk_revoked_scopes_array
  CHECK (JSON_TYPE(revoked_scopes) = 'ARRAY');
```

Opcional (forzar objeto):

```sql
ALTER TABLE users
  ADD CONSTRAINT chk_revoked_scopes_object
  CHECK (JSON_TYPE(revoked_scopes) = 'OBJECT');
```

## Transacciones en Seeds (resumen)

- `START TRANSACTION ... COMMIT` tiene valor cuando el seed escribe en varias tablas y quieres consistencia.
- `ROLLBACK` deshace cambios DML pendientes de la transaccion en la misma sesion.
- En MySQL, DDL (`CREATE/ALTER/DROP`) suele hacer commit implicito; por eso el mayor beneficio transaccional esta en DML.

Ventajas:
- evita estados parciales de datos
- permite validar y decidir commit/rollback en flujo manual

Desventajas/limites:
- no reemplaza backups
- no funciona como control de versiones tipo Git

## ON DUPLICATE KEY UPDATE (resumen)

- Sirve para idempotencia de seed a nivel fila.
- Si existe PK/UNIQUE, actualiza columnas definidas.
- Si no existe, inserta.
- No corrige estructura de tabla (schema).

## Migracion Mixta (DDL + DML)

- Util para bootstrap rapido en etapa temprana cuando estructura y datos estan acoplados.
- Recomendacion al crecer el proyecto: separar schema y data para rollback/debug mas fino.
- En este repo, la ruta principal actual de bootstrap es:

```text
backend/migrations/20260716_bootstrap_dev_mixed.sql
```

## Seguridad operativa en produccion (DB)

Idea clave:

- No se confia en "nadie se equivoca".
- Se disenan permisos y procesos para que un error humano no tenga alcance catastrofico.

Reglas practicas:

- La cuenta del backend no debe tener permisos DDL (`DROP`, `ALTER`, `CREATE`).
- Separar cuentas por rol:
  - cuenta app: solo `SELECT/INSERT/UPDATE/DELETE`
  - cuenta migraciones: `ALTER/CREATE/DROP` (uso controlado)
  - cuenta de emergencia: acceso total, uso excepcional y auditado
- Los cambios de schema deben pasar por migraciones versionadas y revisadas.
- Habilitar backups frecuentes y, en produccion real, recuperacion a punto en el tiempo (binlog).
- Registrar auditoria de quien hizo cambios y cuando.

Sobre "bloquear cambios criticos":

- En MySQL, la defensa principal es control de privilegios y separacion de cuentas.
- Si una cuenta tiene permisos DDL amplios, puede eliminar o alterar objetos criticos.
- Por eso la cuenta "maestra" no debe usarse para operacion diaria.

Nota sobre cuenta maestra (break-glass):

- Debe usarse solo en emergencia.
- Idealmente con controles adicionales: MFA, aprobacion, trazabilidad y acceso temporal.

## Passwords y recuperacion (bcrypt)

- Con bcrypt no puedes recuperar la password original.
- Si un sistema te envia tu password actual por correo, probablemente no usa bcrypt correctamente (o guarda passwords de forma reversible, lo cual es riesgoso).
- Flujo correcto moderno: recuperar acceso con token temporal y luego definir password nueva.
- Regla de oro: nunca enviar password actual en texto plano al usuario.

## Placeholders `?` en queries: de dónde sale cada valor

Cada `?` se rellena en orden con el arreglo que se pasa a `pool.execute(sql, [..])` (evita SQL injection). Columnas de la tabla:

- **Placeholder**: columna de la base de datos que ocupa el `?`.
- **Valor en código**: variable/propiedad que se pasa en el arreglo.
- **Origen en el request**: `req.params`, `req.body` o generado en el servidor.

Archivos: [MysqlUserRepository.ts](../../archive/legacy/backend/src/repositories/mysql/MysqlUserRepository.ts), [app.ts](../../archive/legacy/backend/src/models/app.ts). Origen: controladores [userController.ts](../../archive/legacy/backend/src/controllers/userController.ts), [userScopeController.ts](../../archive/legacy/backend/src/controllers/userScopeController.ts), [userAppRoleController.ts](../../archive/legacy/backend/src/controllers/userAppRoleController.ts), [appController.ts](../../archive/legacy/backend/src/controllers/appController.ts).

### Usuarios (`users`)

| Operación | Placeholder (columna) | Valor en código | Origen en el request |
|-----------|-----------------------|-----------------|----------------------|
| `INSERT users` | `id` | `user.id` | `req.body.id` o generado (`getUserId`) |
| | `username` | `user.username` | `req.body.username` / `name` / `email` |
| | `email` | `user.email` | `req.body.email` (si falta, el username) |
| | `password_hash` | `user.passwordHash` | `req.body.password` pasado por `bcrypt.hash` |
| | `role` | `user.role` | `req.body.role` o primer rol de `appIds` |
| | `scopes` / `revoked_scopes` | `JSON.stringify(user.scopes / revokedScopes)` | `req.body.scopes` / `revokedScopes` |
| `UPDATE users SET scopes, revoked_scopes WHERE id` | `scopes` | `JSON.stringify(scopes)` | `req.body.scope` (agregado/quitado a la lista actual) |
| | `revoked_scopes` | `JSON.stringify(revokedScopes)` | `req.body.scope` (ídem) |
| | `id` (WHERE) | `id` | `req.params.userId` |
| `SELECT ... WHERE ${column} = ?` | `id` / `email` / `username` | `value` | `req.params.userId` / `req.params.email` / body de login |
| `SELECT ... LIMIT ? OFFSET ?` | — | `1000, 0` fijos | no viene del request (la paginación real se hace en memoria en `listUsers` con `req.query.limit/offset`) |

### Usuario ↔ app (`user_apps`)

| Operación | Placeholder (columna) | Valor en código | Origen en el request |
|-----------|-----------------------|-----------------|----------------------|
| `INSERT user_apps` (asignar rol) | `user_id` | `userId` | `req.params.userId` |
| | `app_id` | `appId` | `req.body.appId` |
| | `role` | `resolvedRole` | `req.body.role` (default `user`) |
| `SELECT app_id, role WHERE user_id` | `user_id` | `userId` | `req.params.userId` |
| `DELETE WHERE user_id AND app_id` | `user_id` | `userId` | `req.params.userId` |
| | `app_id` | `appId` | `req.params.appId` |

### Apps y API keys (`apps`, `api_keys`)

| Operación | Placeholder (columna) | Valor en código | Origen en el request |
|-----------|-----------------------|-----------------|----------------------|
| `INSERT apps` | `id` | `id` | generado (`randomUUID`) |
| | `name` | `name` | `req.body.name` |
| | `description` | `description \|\| null` | `req.body.description` |
| `SELECT apps WHERE id` | `id` | `id` | `req.params.appId` |
| `SELECT api_keys WHERE app_id` | `app_id` | `appId` | `req.params.appId` |
| `INSERT api_keys` | `id`, `api_key` | `apiKey.id`, `apiKey.apiKey` | generados (`randomUUID`) |
| | `app_id` | `apiKey.appId` | `req.params.appId` |
| | `scopes` | `JSON.stringify(apiKey.scopes)` | `req.body.scopes` (default `['*']`) |
| `UPDATE api_keys SET revoked_by WHERE api_key` | `revoked_by` | `revokedBy \|\| null` | `req.user.userId` del token |
| | `api_key` | `apiKey` | `req.params.apiKey` |

### Nombres: DB vs código

La conversión es en las funciones `mapUserRow` / `mapAppRow` / `mapApiKeyRow` (`password_hash` → `passwordHash`, `app_id` → `appId`, `revoked_scopes` → `revokedScopes`). No hay estandarizar nada más: la BD usa `snake_case` y el código `camelCase`; el mapeo vive en un solo lugar por tabla.
