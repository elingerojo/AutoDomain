// Abstracción del chequeador de disponibilidad para futuras implementaciones.
// Solo existe la implementación real cloudflare.checker.ts (sin mock ni pruebas).
// AvailabilityResult vive en backend/src/shared/models.ts (sección SOLO BACKEND).

import type { AvailabilityResult } from '../shared/models.js';

export type { AvailabilityResult };

export interface AvailabilityChecker {
  checkMany(dominios: string[]): Promise<AvailabilityResult[]>;
}
