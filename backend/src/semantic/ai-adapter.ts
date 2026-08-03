import type { CandidatoBase } from '../shared/models.js';

// Interfaz de adaptadores de IA. Permite cambiar de proveedor
// (Gemini hoy, OpenAI mañana) de forma transparente.
// Los tipos CandidatoBase viven en backend/src/shared/models.ts.
//
// En el MVP la generación inicial corre en el frontend (unique-names-generator);
// la IA del backend tiene dos roles:
//   - enriquecer: agrega NUEVOS candidatos (variaciones textuales ingeniosas) a
//     partir de la base curada por el visitante (botón "Con IA", ciclo 2+).
//   - calificar: asigna peso y REORDENA la lista actual sin recortarla
//     (calificación automática cuando la lista supera el límite configurable).
export interface AiAdapter {
  readonly nombre: string;

  enriquecer(input: EnriquecerInput): Promise<CandidatoBase[]>;
  calificar(input: CalificarInput): Promise<CandidatoBase[]>;
}

export interface EnriquecerInput {
  idea: string;
  ciudad: string;
  categoria: string;
  palabras: string[];
  // Nombres base actuales curados por el visitante.
  base: string[];
}

export interface CalificarInput {
  idea: string;
  ciudad: string;
  categoria: string;
  palabras: string[];
  // Nombres base actuales con su peso (para reordenar/asignar prioridad).
  base: CandidatoBase[];
}

export type { CandidatoBase };
