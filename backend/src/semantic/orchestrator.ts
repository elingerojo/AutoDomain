import type { AiAdapter, Candidato, GenerarRequest } from './ai-adapter.js';
import { OwnGenerator } from './own-generator.js';

export type { Candidato, GenerarRequest };

// Orquestador del motor híbrido: fusiona candidatos propios + adaptadores de IA,
// deduplica (conserva el mayor peso), sanea el formato y unifica/normaliza los
// pesos a una escala común 0–1 para que el frontend dimensione la nube.
export class Orchestrator {
  constructor(
    private readonly propio: OwnGenerator,
    private readonly adaptadores: AiAdapter[] = [],
  ) {}

  async generateCandidates(input: GenerarRequest): Promise<Candidato[]> {
    const propios = this.propio.generate(input);

    const externos: Candidato[] = [];
    for (const adaptador of this.adaptadores) {
      try {
        externos.push(...(await adaptador.generateCandidates(input)));
      } catch (err) {
        // El fallo de un adaptador de IA no debe romper el flujo:
        // se conservan los candidatos propios (fallback determinista).
        console.warn(
          `[orchestrator] El adaptador "${adaptador.nombre}" falló; se usan solo candidatos propios.`,
          err,
        );
      }
    }

    return this.normalizar(this.fusionar([...propios, ...externos]));
  }

  // Deduplica por dominio (conserva el mayor peso) y sanea el formato.
  private fusionar(candidatos: Candidato[]): Candidato[] {
    const mapa = new Map<string, Candidato>();
    for (const candidato of candidatos) {
      const dominio = this.sanearDominio(candidato.dominio);
      if (!dominio) continue;
      const previo = mapa.get(dominio);
      if (!previo || candidato.peso > previo.peso) {
        mapa.set(dominio, { dominio, peso: candidato.peso });
      }
    }
    return [...mapa.values()];
  }

  // Normaliza los pesos a una escala común 0–1 (dimensiona la nube de forma consistente).
  private normalizar(candidatos: Candidato[]): Candidato[] {
    const max = Math.max(...candidatos.map((c) => c.peso), 0);
    if (max <= 0) return candidatos.map((c) => ({ ...c, peso: 0.5 }));
    return candidatos
      .map((c) => ({ ...c, peso: Math.round((c.peso / max) * 100) / 100 }))
      .sort((a, b) => b.peso - a.peso);
  }

  private sanearDominio(dominio: string): string {
    const limpio = dominio
      .toLowerCase()
      .trim()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '')
      .replace(/^www\./, '');
    // Formato: etiqueta(s) + extensión (ej. ejemplo.com, ejemplo.com.mx).
    const etiqueta = '[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?';
    if (!new RegExp(`^${etiqueta}(\\\\.${etiqueta})+$`).test(limpio)) return '';
    return limpio;
  }
}
