import postgres from 'postgres';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from './schema.js';

export type Database = PostgresJsDatabase<typeof schema>;

let db: Database | undefined;
let sql: postgres.Sql | undefined;

// Inicializa la conexión a Neon (Drizzle + postgres-js). Se llama una sola vez al arrancar.
export function initDb(databaseUrl: string): Database {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL no está definida. El POC requiere Neon para persistir propuestas y dominios.');
  }
  sql = postgres(databaseUrl, { max: 1, prepare: false });
  db = drizzle(sql, { schema });
  return db;
}

export function getDb(): Database {
  if (!db) {
    throw new Error(
      'La base de datos no está configurada: falta DATABASE_URL. ' +
        'Define la variable de entorno (Railway/Vercel o tu shell) y reinicia el backend.',
    );
  }
  return db;
}

// Usado por GET /health para reportar si la DB está accesible.
export async function checkConnection(): Promise<boolean> {
  if (!db || !sql) return false;
  try {
    await sql`select 1`;
    return true;
  } catch {
    return false;
  }
}

export { schema };
