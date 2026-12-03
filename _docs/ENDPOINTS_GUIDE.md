# Guía de Endpoints
**Última actualización:** 2026-07-02  
**Estado:** active  
**Ámbito:** Referencia completa de endpoints API

> **Referencia de la implementación existente:** Verificar rutas y permisos contra el código; esta guía no es el contrato aprobado para APIs futuras. Los diseños y contratos nuevos deben seguir los PRD y requisitos técnicos acordados.

---

## Información General

**Servidor activo:** [backend/src/index.ts](../archive/legacy/backend/src/index.ts)
**Base URL:** `http://localhost:4000/api`  
**Nota:** Todos los endpoints se prefijan con `/api`. En las tablas siguientes se omite por brevedad.

---

## Headers Runtime (Opcionales)

| Header | Valores |
|--------|---------|
| `x-runtime-env` | `dev`, `prod` |
| `x-data-source` | `mysql`, `memory` |

**Headers de respuesta de trazabilidad:**
- `x-runtime-env-requested`, `x-runtime-env-served`
- `x-data-source-requested`, `x-data-source-served`
- `x-data-source-fallback`, `x-data-source-mysql-available`

---

## Tabla de Endpoints por Categoría

### Health & Runtime

| Método | Endpoint | Autenticación | Descripción |
|--------|----------|---------------|-------------|
| GET | `/health` | No | Health check general del servidor |
| GET | `/runtime/status` | No | Diagnostico runtime: datasource, MySQL health, configuración activa |

---

### Autenticación

| Método | Endpoint | Autenticación | Descripción |
|--------|----------|---------------|-------------|
| POST | `/auth/login` | No | Login usuario: retorna JWT |
| POST | `/auth/token` | No | Intercambia API key por token de app |

---

### Gestión de Usuarios

| Método | Endpoint | Autenticación | Descripción |
|--------|----------|---------------|-------------|
| GET | `/users` | Bearer (read:users) | Lista usuarios con paginación (?limit=20&offset=0) |
| POST | `/users` | Bearer (write:users) | Crear usuario nuevo |
| GET | `/users/by-email/:email` | Token + `read:users` | Buscar usuario por email |
| GET | `/users/by-username/:username` | Token + `read:users` | Buscar usuario por username |
| GET | `/users/:userId` | Token (propio o `read:users`) | Obtener usuario por ID |
| GET | `/users/:userId/apps` | Token (propio o `read:users`) | Listar apps a las que tiene acceso |
| POST | `/users/:userId/apps` | Bearer (write:users + acceso a la app) | Asignar usuario a app con rol |
| DELETE | `/users/:userId/apps/:appId` | Bearer (write:users + acceso a la app) | Remover usuario de app |

**Riesgo actual:** El listado de apps de un usuario puede incluir valores de API keys; su protección es un [bloqueante del piloto](PENDIENTES.md).

---

### Gestión de Scopes

| Método | Endpoint | Autenticación | Descripción |
|--------|----------|---------------|-------------|
| GET | `/users/:userId/scopes` | Token (propio o con scope global `*`) | Consultar scopes derivados, directos, revocados y efectivos |
| POST | `/users/:userId/scopes` | Token + `write:users` | Agregar scope directo a usuario (formato: `appId:action:resource`) |
| DELETE | `/users/:userId/scopes` | Token + `write:users` | Remover scope directo de usuario |
| POST | `/users/:userId/revoked-scopes` | Token + `write:users` | Revocar scope específico (explicit deny) |
| DELETE | `/users/:userId/revoked-scopes` | Token + `write:users` | Restaurar scope previamente revocado |

---

### Gestión de Aplicaciones

| Método | Endpoint | Autenticación | Descripción |
|--------|----------|---------------|-------------|
| GET | `/apps` | Bearer | Listar todas las aplicaciones |
| POST | `/apps` | Bearer (admin) | Crear aplicación nueva |
| POST | `/apps/:appId/apikeys` | Bearer (admin + acceso a la app) | Crear API key para aplicación |
| POST | `/apps/:appId/apikeys/:apiKey/revoke` | Bearer (admin + acceso a la app) | Revocar API key en app específica |
| DELETE | `/apps/apikeys/:apiKey` | Bearer (admin) | Buscar la API key y revocarla en la primera app coincidente |

**Riesgo actual:** El listado de apps puede incluir valores de API keys; su protección es un [bloqueante del piloto](PENDIENTES.md).

---

### Auditoría

| Método | Endpoint | Autenticación | Descripción |
|--------|----------|---------------|-------------|
| GET | `/audit-logs` | No | Obtener eventos de auditoría |

**Riesgo actual:** La ruta no exige autenticación; su protección es un [bloqueante del piloto](PENDIENTES.md).

---

### Catálogo

| Método | Endpoint | Autenticación | Descripción |
|--------|----------|---------------|-------------|
| - | `/catalog/*` | - | Sin endpoints implementados actualmente en backend activo |

---

## Leyenda de Autenticación

| Valor | Significado |
|-------|------------|
| `No` | Endpoint público, sin autenticación requerida |
| `Bearer` | Requiere token JWT en header `Authorization: Bearer <token>` |
| `Bearer (scope)` | Requiere token Bearer + scope específico |
| `Bearer (admin)` | Requiere token Bearer + rol admin |

---

## Guía Rápida por Caso de Uso

### Crear un usuario e inmediatamente darle acceso a una app

Ver el [orden de pruebas de usuarios](DOCUMENTATION.md#orden-recomendado-de-pruebas-usuarios).

### Gestionar permisos granulares

Ver el [orden de pruebas de scopes](DOCUMENTATION.md#orden-recomendado-de-pruebas-scopes).

### Generar token desde API key

Ver la [emisión de token de app](DOCUMENTATION.md#issuance-de-token-de-app-api-key).

---

## Diagnóstico del Sistema

Usa `/api/runtime/status` para:
- Verificar qué datasource está activo (MySQL vs Memory)
- Revisar latencia de MySQL
- Validar que los headers de runtime se aplican correctamente

Ejemplo:
```bash
curl -H "x-runtime-env: dev" \
     -H "x-data-source: mysql" \
     http://localhost:4000/api/runtime/status
```