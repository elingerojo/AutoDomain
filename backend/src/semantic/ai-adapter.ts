import type { Candidato, GenerarRequest } from '../shared/models.js';

// Interfaz de adaptadores de IA. Permite cambiar de proveedor
// (Gemini hoy, OpenAI mañana) de forma transparente.
// Los tipos Candidato y GenerarRequest viven en backend/src/shared/models.ts.
export interface AiAdapter {
  readonly nombre: string;
  generateCandidates(input: GenerarRequest): Promise<Candidato[]>;
}

export type { Candidato, GenerarRequest };
