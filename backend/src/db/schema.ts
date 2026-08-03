import { doublePrecision, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

// Máquina de estados por dominio (persistida en Neon):
// preguntado -> disponible | no_disponible -> solicitado -> asignado (solo MVP tras pago).
export const estadoDominioEnum = pgEnum('estado_dominio', [
  'preguntado',
  'disponible',
  'no_disponible',
  'solicitado',
  'asignado',
]);

// Una fila por ciclo de generación.
export const propuestas = pgTable('propuestas', {
  id: uuid('id').defaultRandom().primaryKey(),
  idea: text('idea').notNull(),
  ciudad: text('ciudad').notNull(),
  token: text('token').notNull(),
  creadaEn: timestamp('creada_en', { withTimezone: true }).defaultNow().notNull(),
});

// Una fila por dominio consultado contra Cloudflare (se crea en "verificar").
export const dominios = pgTable('dominios', {
  id: uuid('id').defaultRandom().primaryKey(),
  propuestaId: uuid('propuesta_id')
    .notNull()
    .references(() => propuestas.id, { onDelete: 'cascade' }),
  dominio: text('dominio').notNull(),
  // Peso normalizado (0–1) calculado por el orquestador semántico.
  peso: doublePrecision('peso').notNull(),
  estado: estadoDominioEnum('estado').notNull().default('preguntado'),
  // 'standard' | 'premium' (solo cuando está disponible).
  tier: text('tier'),
  // Motivo de no disponibilidad (nullable).
  reason: text('reason'),
  preguntadoEn: timestamp('preguntado_en', { withTimezone: true }),
  resultadoEn: timestamp('resultado_en', { withTimezone: true }),
  solicitadoEn: timestamp('solicitado_en', { withTimezone: true }),
  asignadoEn: timestamp('asignado_en', { withTimezone: true }),
});

export type Propuesta = typeof propuestas.$inferSelect;
export type NuevaPropuesta = typeof propuestas.$inferInsert;
export type Dominio = typeof dominios.$inferSelect;
export type NuevoDominio = typeof dominios.$inferInsert;
