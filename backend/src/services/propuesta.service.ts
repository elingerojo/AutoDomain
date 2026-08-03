import { and, eq } from 'drizzle-orm';
import { getDb } from '../db/client.js';
import { dominios, propuestas } from '../db/schema.js';
import { ESTADOS } from '../db/estados.js';
import type { Config, DominioDisponible, ResumenConfirmacion } from '../shared/models.js';
import type { Orchestrator } from '../semantic/orchestrator.js';
import type { AvailabilityChecker } from '../availability/checker.interface.js';

export type { DominioDisponible, ResumenConfirmacion };

export class NotFoundError extends Error {}
export class ConflictError extends Error {}

export class PropuestaService {
  constructor(
    private readonly deps: {
      config: Config;
      orchestrator: Orchestrator;
      checker: AvailabilityChecker;
    },
  ) {}

  // Genera ~20 candidatos con peso (propio + Gemini opcional) y crea una propuesta
  // en Neon. No crea filas en "dominios" (eso ocurre al verificar).
  async generar(
    input: { idea: string; ciudad: string },
  ): Promise<{ propuestaId: string; candidatos: Array<{ dominio: string; peso: number }> }> {
    const candidatos = await this.deps.orchestrator.generateCandidates(input);
    const [propuesta] = await getDb()
      .insert(propuestas)
      .values({ idea: input.idea, ciudad: input.ciudad, token: this.deps.config.pocToken })
      .returning({ id: propuestas.id });
    return { propuestaId: propuesta.id, candidatos };
  }

  // Crea una fila "dominios" por candidato en estado preguntado, consulta
  // Cloudflare y actualiza a disponible/no_disponible (persistiendo tier y reason).
  async verificar(input: { propuestaId: string; dominios: string[] }): Promise<{ dominios: DominioDisponible[] }> {
    const db = getDb();

    const [propuesta] = await db.select().from(propuestas).where(eq(propuestas.id, input.propuestaId)).limit(1);
    if (!propuesta) throw new NotFoundError('Propuesta no encontrada');

    // Reconstruimos los pesos a partir de la idea/ciudad persistida
    // (generar no guarda filas de dominios).
    const candidatos = await this.deps.orchestrator.generateCandidates({
      idea: propuesta.idea,
      ciudad: propuesta.ciudad,
    });
    const pesos = new Map(candidatos.map((c) => [c.dominio, c.peso]));

    const ahora = new Date();
    for (const dominio of input.dominios) {
      await db
        .insert(dominios)
        .values({
          propuestaId: propuesta.id,
          dominio,
          peso: pesos.get(dominio) ?? 0.5,
          estado: ESTADOS.PREGUNTADO,
          preguntadoEn: ahora,
        })
        .onConflictDoNothing();
    }

    const resultados = await this.deps.checker.checkMany(input.dominios);

    for (const resultado of resultados) {
      await db
        .update(dominios)
        .set({
          estado: resultado.registrable ? ESTADOS.DISPONIBLE : ESTADOS.NO_DISPONIBLE,
          tier: resultado.registrable ? (resultado.tier ?? 'standard') : undefined,
          reason: resultado.registrable ? undefined : (resultado.reason ?? 'invalid_or_omitted'),
          resultadoEn: ahora,
        })
        .where(and(eq(dominios.propuestaId, propuesta.id), eq(dominios.dominio, resultado.dominio)));
    }

    // Solo disponibles, con peso normalizado entre disponibles (importancia visual).
    const disponibles = resultados.filter((r) => r.registrable);
    const maxPeso = Math.max(...disponibles.map((d) => pesos.get(d.dominio) ?? 0), 0);
    const lista: DominioDisponible[] = disponibles
      .map((d) => ({
        dominio: d.dominio,
        pesoNormalizado: maxPeso > 0 ? (pesos.get(d.dominio) ?? 0) / maxPeso : 0.5,
        tier: (d.tier ?? 'standard') as 'standard' | 'premium',
      }))
      .sort((a, b) => b.pesoNormalizado - a.pesoNormalizado);

    return { dominios: lista };
  }

  // Valida que el dominio esté disponible y lo marca como solicitado.
  async confirmar(input: { propuestaId: string; dominio: string }): Promise<ResumenConfirmacion> {
    const db = getDb();

    const [fila] = await db
      .select()
      .from(dominios)
      .where(and(eq(dominios.propuestaId, input.propuestaId), eq(dominios.dominio, input.dominio)))
      .limit(1);

    if (!fila) {
      throw new NotFoundError(`El dominio "${input.dominio}" no pertenece a la propuesta indicada`);
    }

    // Solo un dominio "disponible" puede pasar a "solicitado".
    if (fila.estado !== ESTADOS.DISPONIBLE) {
      throw new ConflictError(
        `El dominio "${input.dominio}" no está disponible para confirmar (estado actual: ${fila.estado})`,
      );
    }

    await db
      .update(dominios)
      .set({ estado: ESTADOS.SOLICITADO, solicitadoEn: new Date() })
      .where(and(eq(dominios.propuestaId, input.propuestaId), eq(dominios.dominio, input.dominio)));

    return { dominio: input.dominio, estado: 'solicitado', siguientePaso: 'pago' };
  }
}
