// Modelos del flujo de propuesta (frontend).
// Fuente única de verdad: backend/src/shared/models.ts, con secciones por
// comentarios ([COMPARTIDOS], [SOLO BACKEND], [SOLO FRONTEND]).
// Este archivo re-exporta los tipos que usa el frontend (imports desde
// '../../../../backend/src/shared/models') y define los tipos locales de la UI.

export type {
  CandidatoBase,
  DominioCurado,
  TierDominio,
  DominioDisponible,
  ResumenConfirmacion,
  RespuestaCrear,
  RespuestaActualizar,
  RespuestaEnriquecer,
  RespuestaCalificar,
  RespuestaGuardarCandidatos,
  RespuestaRehidratar,
  RespuestaVerificar,
  CrearRequest,
  ActualizarRequest,
  EnriquecerRequest,
  CalificarRequest,
  GuardarCandidatosRequest,
  VerificarRequest,
  ConfirmarRequest,
  ProvisionarRequest,
  DominioGuardado,
  DominioItem,
  EventoToggle,
} from '../../../../backend/src/shared/models';

// ----------------------------------------------------------------------------
// [SOLO FRONTEND] Estado de la UI por sección
// ----------------------------------------------------------------------------

// Palabra de la nube de la Sección 1 (idea + ciudad + categoría + modismos).
export interface PalabraItem {
  palabra: string;
  seleccionado: boolean;
}

// Candidato editable de la Sección 2: un nombre base con su texto editable,
// su peso y si está marcado como "elegido". Los TLDs se eligen de forma GLOBAL
// en la Sección 2 (aplican a todas las palabras base) y se aplican al guardar.
export interface CandidatoEditable {
  base: string;
  peso: number; // 0–1
  elegido: boolean;
}
