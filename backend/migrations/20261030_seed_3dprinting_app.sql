-- Registra la app 3dprinting en la base central (jirdcom_myapps).
-- Idempotente: se puede re-ejecutar. NO incluye la API key real.
--
-- ANTES DE EJECUTAR: generar una key propia (no usar la de dev en producción):
--   node -e "console.log('3dprinting_' + require('crypto').randomBytes(24).toString('hex'))"
-- y reemplazar @plugin_key. Guardarla solo en la config del plugin (api_key).
-- Alcance: report:printers (el plugin NO puede crear ni borrar impresoras).
-- Ejecutar con: mysql -u USUARIO -p jirdcom_myapps < 20261030_seed_3dprinting_app.sql

SET @plugin_key = 'REEMPLAZAR_POR_KEY_GENERADA';

START TRANSACTION;

INSERT INTO apps (id, name, description)
VALUES ('3dprinting', '3DPrinting', 'Impresoras 3D, modelos y trabajos de impresion')
ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description);

INSERT INTO api_keys (id, app_id, api_key, scopes)
VALUES ('k3dprinting1', '3dprinting', @plugin_key, JSON_ARRAY('3dprinting:report:printers'))
ON DUPLICATE KEY UPDATE scopes = VALUES(scopes);

-- Rol admin de jorge en 3dprinting (id del seed de dev; verificar que coincide en tu BD).
INSERT INTO user_apps (user_id, app_id, role)
SELECT id, '3dprinting', 'admin' FROM users WHERE username = 'jorge'
ON DUPLICATE KEY UPDATE role = VALUES(role);

COMMIT;

-- Verificación
SELECT id, name FROM apps WHERE id = '3dprinting';
SELECT id, app_id, scopes, revoked FROM api_keys WHERE app_id = '3dprinting';
SELECT user_id, app_id, role FROM user_apps WHERE app_id = '3dprinting';

-- Revertir:
--   DELETE FROM user_apps WHERE app_id = '3dprinting';
--   DELETE FROM api_keys  WHERE app_id = '3dprinting';
--   DELETE FROM apps      WHERE id = '3dprinting';
