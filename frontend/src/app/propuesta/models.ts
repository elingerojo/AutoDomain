// Modelos del flujo de propuesta (frontend).
// Fuente única de verdad: backend/src/shared/models.ts, con secciones por
// comentarios ([COMPARTIDOS], [SOLO BACKEND], [SOLO FRONTEND]).
// Este archivo re-exporta los tipos que usa el frontend (imports desde
// '../../../../backend/src/shared/models') para mantener una superficie de
// import estable: los componentes importan desde './models'.
export type {
  Candidato,
  TierDominio,
  DominioDisponible,
  ResumenConfirmacion,
  RespuestaGenerar,
  RespuestaVerificar,
  GenerarRequest,
  VerificarRequest,
  ConfirmarRequest,
  ProvisionarRequest,
  DominioItem,
  EventoToggle,
} from '../../../../backend/src/shared/models';
