import { defineConfig } from 'drizzle-kit';

// Configuración de Drizzle Kit para generar/aplicar migraciones en Neon.
// Uso: npm run db:generate | db:migrate | db:push (requiere DATABASE_URL).
// No usa dotenv: define DATABASE_URL en el entorno (Railway/Vercel o tu shell).
export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? '',
  },
  strict: true,
  verbose: true,
});
