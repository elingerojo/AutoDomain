// Enum y transiciones válidas de la máquina de estados por dominio.
// "asignado" solo se alcanza en el MVP tras el pago (fuera del alcance del POC).
// EstadoDominio y TierDominio viven en backend/src/shared/models.ts (sección SOLO BACKEND).

import type { EstadoDominio, TierDominio } from '../shared/models.js';

export type { EstadoDominio, TierDominio };

export const ESTADOS = {
  CANDIDATO: 'candidato',
  PREGUNTADO: 'preguntado',
  DISPONIBLE: 'disponible',
  NO_DISPONIBLE: 'no_disponible',
  SOLICITADO: 'solicitado',
  ASIGNADO: 'asignado',
} as const;

export const TRANSICIONES_VALIDAS: Record<EstadoDominio, EstadoDominio[]> = {
  candidato: ['preguntado'],
  preguntado: ['disponible', 'no_disponible'],
  disponible: ['solicitado'],
  no_disponible: [],
  solicitado: ['asignado'],
  asignado: [],
};

// Las transiciones se validan en el servicio (ej. solo un "disponible" pasa a "solicitado").
export function puedeTransicionar(desde: EstadoDominio, hacia: EstadoDominio): boolean {
  return TRANSICIONES_VALIDAS[desde].includes(hacia);
}
