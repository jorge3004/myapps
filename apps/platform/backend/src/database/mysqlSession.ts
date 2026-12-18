import type { Connection } from 'mysql2/promise'

export async function initializeMySqlSession(connection: Pick<Connection, 'query'>): Promise<void> {
  await connection.query("SET SESSION sql_mode = CONCAT_WS(',', NULLIF(@@SESSION.sql_mode, ''), 'STRICT_ALL_TABLES')")
}
