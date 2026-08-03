import type { AiAdapter, CalificarInput, EnriquecerInput } from './ai-adapter.js';
import type { CandidatoBase } from '../shared/models.js';

export type { CandidatoBase };

// Orquestador del motor semántico del backend. En el MVP la generación inicial
// corre en el frontend (unique-names-generator); aquí solo se maneja la IA:
//   - enriquecer: fusiona las respuestas de los adaptadores (Gemini) y deduplica.
//   - calificar:  reordena la lista actual por prioridad (fallback determinista
//                 sin GEMINI_API_KEY: conserva el orden por peso actual).
// Ambos normalizan los pesos a una escala común 0–1 para la nube de palabras.
export class Orchestrator {
  constructor(private readonly adaptadores: AiAdapter[] = []) {}

  async enriquecer(input: EnriquecerInput): Promise<CandidatoBase[]> {
    const nuevos: CandidatoBase[] = [];
    for (const adaptador of this.adaptadores) {
      try {
        nuevos.push(...(await adaptador.enriquecer(input)));
      } catch (err) {
        // El fallo de un adaptador de IA no debe romper el flujo.
        console.warn(
          `[orchestrator] El adaptador "${adaptador.nombre}" falló en enriquecer; se omite.`,
          err,
        );
      }
    }
    return this.normalizar(this.fusionar(nuevos, new Set(input.base)));
  }

  async calificar(input: CalificarInput): Promise<CandidatoBase[]> {
    for (const adaptador of this.adaptadores) {
      try {
        const calificados = await adaptador.calificar(input);
        // El adaptador devuelve TODA la lista reordenada; se conservan los pesos
        // originales de los candidatos que no vienen calificados y se normaliza.
        const porBase = new Map(input.base.map((c) => [c.base, c]));
        const completa: CandidatoBase[] = calificados.map((c) => {
          const previo = porBase.get(c.base);
          return { base: c.base, peso: c.peso ?? previo?.peso ?? 0.5 };
        });
        return this.normalizar(completa);
      } catch (err) {
        console.warn(
          `[orchestrator] El adaptador "${adaptador.nombre}" falló en calificar; se usa fallback.`,
          err,
        );
      }
    }
    // Fallback determinista: ordena por peso actual (mayor primero).
    return this.normalizar([...input.base].sort((a, b) => b.peso - a.peso));
  }

  // Deduplica por base (conserva el mayor peso) y excluye la base actual.
  private fusionar(candidatos: CandidatoBase[], yaExistentes: Set<string>): CandidatoBase[] {
    const mapa = new Map<string, CandidatoBase>();
    for (const candidato of candidatos) {
      const base = this.sanearBase(candidato.base);
      if (!base || yaExistentes.has(base)) continue;
      const previo = mapa.get(base);
      if (!previo || candidato.peso > previo.peso) {
        mapa.set(base, { base, peso: candidato.peso });
      }
    }
    return [...mapa.values()];
  }

  // Normaliza los pesos a una escala común 0–1 (dimensiona la nube de forma consistente).
  private normalizar(candidatos: CandidatoBase[]): CandidatoBase[] {
    if (candidatos.length === 0) return [];
    const max = Math.max(...candidatos.map((c) => c.peso), 0);
    if (max <= 0) return candidatos.map((c) => ({ ...c, peso: 0.5 }));
    return candidatos
      .map((c) => ({ ...c, peso: Math.round((c.peso / max) * 100) / 100 }))
      .sort((a, b) => b.peso - a.peso);
  }

  private sanearBase(base: string): string {
    const limpia = base.toLowerCase().trim().replace(/[^a-z0-9-]/g, '');
    return limpia.length >= 3 && limpia.length <= 63 ? limpia : '';
  }
}
