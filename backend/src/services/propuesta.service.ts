import { and, eq, inArray } from 'drizzle-orm';
import { getDb } from '../db/client.js';
import { dominios, propuestas } from '../db/schema.js';
import { ESTADOS } from '../db/estados.js';
import type {
  ActualizarRequest,
  CandidatoBase,
  Config,
  CrearRequest,
  DominioDisponible,
  DominioGuardado,
  DominioCurado,
  ResumenConfirmacion,
  RespuestaActualizar,
  RespuestaCrear,
  RespuestaGuardarCandidatos,
  RespuestaRehidratar,
  RespuestaVerificar,
} from '../shared/models.js';
import type { Orchestrator } from '../semantic/orchestrator.js';
import type { AvailabilityChecker } from '../availability/checker.interface.js';

export type { DominioDisponible, ResumenConfirmacion };

export class NotFoundError extends Error {}
export class ConflictError extends Error {}

// Extensiones soportadas por la verificación (mismo set que el POC).
const TLDS_VALIDOS = ['.com', '.mx', '.com.mx', '.studio', '.design', '.online', '.shop'];

function sanearBase(base: string): string {
  const limpia = base.toLowerCase().trim().replace(/[^a-z0-9-]/g, '');
  return limpia.length >= 3 && limpia.length <= 63 ? limpia : '';
}

export class PropuestaService {
  constructor(
    private readonly deps: {
      config: Config;
      orchestrator: Orchestrator;
      checker: AvailabilityChecker;
    },
  ) {}

  // Crea la propuesta al iniciar la Sección 1 (persistencia Híbrida).
  async crear(input: CrearRequest): Promise<RespuestaCrear> {
    const [propuesta] = await getDb()
      .insert(propuestas)
      .values({
        idea: input.idea.trim(),
        ciudad: input.ciudad.trim(),
        categoria: input.categoria.trim(),
        palabras: input.palabras.map((p) => p.trim()).filter((p) => p.length > 0),
        token: this.deps.config.pocToken,
      })
      .returning({ id: propuestas.id });
    return { propuestaId: propuesta.id };
  }

  // Actualiza la Sección 1 sobre la misma propuesta (upsert de la fila).
  async actualizar(id: string, input: ActualizarRequest): Promise<RespuestaActualizar> {
    const [propuesta] = await getDb()
      .update(propuestas)
      .set({
        idea: input.idea.trim(),
        ciudad: input.ciudad.trim(),
        categoria: input.categoria.trim(),
        palabras: input.palabras.map((p) => p.trim()).filter((p) => p.length > 0),
      })
      .where(eq(propuestas.id, id))
      .returning({ id: propuestas.id });
    if (!propuesta) throw new NotFoundError('Propuesta no encontrada');
    return { propuestaId: propuesta.id };
  }

  // Devuelve la propuesta + sus dominios guardados para retomar la sesión.
  async rehidratar(id: string): Promise<RespuestaRehidratar> {
    const db = getDb();
    const [propuesta] = await db.select().from(propuestas).where(eq(propuestas.id, id)).limit(1);
    if (!propuesta) throw new NotFoundError('Propuesta no encontrada');

    const filas = await db
      .select()
      .from(dominios)
      .where(eq(dominios.propuestaId, propuesta.id))
      .orderBy(dominios.peso);

    const guardados: DominioGuardado[] = filas.map((f) => ({
      base: f.base,
      tld: f.tld,
      dominio: f.dominio,
      peso: f.peso,
      estado: f.estado,
      tier: (f.tier as 'standard' | 'premium' | null) ?? null,
    }));

    return {
      propuesta: {
        id: propuesta.id,
        idea: propuesta.idea,
        ciudad: propuesta.ciudad,
        categoria: propuesta.categoria,
        palabras: propuesta.palabras,
      },
      dominios: guardados,
    };
  }

  // Botón "Con IA" (ciclo 2+): Gemini agrega nuevos nombres base con peso.
  async enriquecer(id: string, base: string[]): Promise<CandidatoBase[]> {
    const propuesta = await this.obtenerPropuesta(id);
    const baseLimpia = base.map(sanearBase).filter((b) => b.length > 0);
    return this.deps.orchestrator.enriquecer({
      idea: propuesta.idea,
      ciudad: propuesta.ciudad,
      categoria: propuesta.categoria,
      palabras: propuesta.palabras,
      base: baseLimpia,
    });
  }

  // Calificación automática: reordena la lista actual por prioridad (sin recorte).
  async calificar(id: string, base: CandidatoBase[]): Promise<CandidatoBase[]> {
    const propuesta = await this.obtenerPropuesta(id);
    const baseLimpia: CandidatoBase[] = base
      .map((c) => ({ base: sanearBase(c.base), peso: Number(c.peso) }))
      .filter((c) => c.base.length > 0);
    return this.deps.orchestrator.calificar({
      idea: propuesta.idea,
      ciudad: propuesta.ciudad,
      categoria: propuesta.categoria,
      palabras: propuesta.palabras,
      base: baseLimpia,
    });
  }

  // Sección 2 -> 3: persiste los candidatos curados en estado "candidato".
  // Reemplaza (transacción) las filas candidato previas de la propuesta.
  async guardarCandidatos(id: string, candidatos: DominioCurado[]): Promise<RespuestaGuardarCandidatos> {
    const db = getDb();
    const propuesta = await this.obtenerPropuesta(id);

    const curados: DominioCurado[] = candidatos
      .map((c) => ({
        base: sanearBase(c.base),
        tlds: (Array.isArray(c.tlds) ? c.tlds : [])
          .map((t) => String(t).trim().toLowerCase())
          .filter((t) => TLDS_VALIDOS.includes(t)),
        peso: Math.min(1, Math.max(0, Number(c.peso) || 0)),
      }))
      .filter((c) => c.base.length > 0 && c.tlds.length > 0);

    if (curados.length === 0) {
      throw new ConflictError('No hay candidatos curados válidos para guardar');
    }
    if (curados.length > this.deps.config.maxBases) {
      throw new ConflictError(`Máximo ${this.deps.config.maxBases} nombres base por propuesta`);
    }

    const filas = curados.flatMap((c) =>
      c.tlds.map((tld) => ({
        propuestaId: propuesta.id,
        base: c.base,
        tld,
        dominio: `${c.base}${tld}`,
        peso: c.peso,
        estado: ESTADOS.CANDIDATO,
      })),
    );

    await db.transaction(async (tx) => {
      // Reemplaza solo las filas candidato previas (las verificadas/confirmadas se conservan).
      await tx
        .delete(dominios)
        .where(and(eq(dominios.propuestaId, propuesta.id), eq(dominios.estado, ESTADOS.CANDIDATO)));
      if (filas.length > 0) await tx.insert(dominios).values(filas);
    });

    return { dominios: filas.map((f) => f.dominio) };
  }

  // Sección 3: verifica disponibilidad real en Cloudflare solo de los dominios
  // seleccionados (ya persistidos en estado "candidato").
  async verificar(id: string, dominiosSeleccionados: string[]): Promise<RespuestaVerificar> {
    const db = getDb();
    const propuesta = await this.obtenerPropuesta(id);

    if (dominiosSeleccionados.length > this.deps.config.maxVerifyCandidates) {
      throw new ConflictError(
        `Máximo ${this.deps.config.maxVerifyCandidates} dominios por verificación`,
      );
    }

    const filas = await db
      .select()
      .from(dominios)
      .where(
        and(
          eq(dominios.propuestaId, propuesta.id),
          eq(dominios.estado, ESTADOS.CANDIDATO),
          inArray(dominios.dominio, dominiosSeleccionados),
        ),
      );

    if (filas.length === 0) {
      throw new NotFoundError('Ninguno de los dominios seleccionados está guardado como candidato');
    }

    const ahora = new Date();
    for (const fila of filas) {
      await db
        .update(dominios)
        .set({ estado: ESTADOS.PREGUNTADO, preguntadoEn: ahora })
        .where(and(eq(dominios.propuestaId, propuesta.id), eq(dominios.dominio, fila.dominio)));
    }

    const pesos = new Map(filas.map((f) => [f.dominio, f.peso]));
    const resultados = await this.deps.checker.checkMany(dominiosSeleccionados);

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
  // La advertencia definitiva es de UI (frontend); aquí solo la transición de estado.
  async confirmar(id: string, dominio: string): Promise<ResumenConfirmacion> {
    const db = getDb();
    const propuesta = await this.obtenerPropuesta(id);

    const [fila] = await db
      .select()
      .from(dominios)
      .where(and(eq(dominios.propuestaId, propuesta.id), eq(dominios.dominio, dominio)))
      .limit(1);

    if (!fila) {
      throw new NotFoundError(`El dominio "${dominio}" no pertenece a la propuesta indicada`);
    }

    if (fila.estado !== ESTADOS.DISPONIBLE) {
      throw new ConflictError(
        `El dominio "${dominio}" no está disponible para confirmar (estado actual: ${fila.estado})`,
      );
    }

    await db
      .update(dominios)
      .set({ estado: ESTADOS.SOLICITADO, solicitadoEn: new Date() })
      .where(and(eq(dominios.propuestaId, propuesta.id), eq(dominios.dominio, dominio)));

    return { dominio, estado: 'solicitado', siguientePaso: 'pago' };
  }

  private async obtenerPropuesta(id: string) {
    const [propuesta] = await getDb()
      .select()
      .from(propuestas)
      .where(eq(propuestas.id, id))
      .limit(1);
    if (!propuesta) throw new NotFoundError('Propuesta no encontrada');
    return propuesta;
  }
}
