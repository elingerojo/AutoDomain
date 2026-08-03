// ============================================================================
// MODELOS (backend/src/shared/models.ts)
// ----------------------------------------------------------------------------
// Fuente única de verdad de los modelos del proyecto. El archivo es
// auto-contenido (solo tipos, sin imports) para que pueda compilarse tanto en
// el backend (ESM/NodeNext) como en el frontend Angular (bundler).
//
// Secciones:
//   [COMPARTIDOS]  -> usados por backend y frontend (contrato HTTP).
//   [SOLO BACKEND] -> internos del backend (config, DB, checker, estados).
//   [SOLO FRONTEND]-> internos de la UI (estado de selección de la nube/listas).
// ============================================================================

// ----------------------------------------------------------------------------
// [COMPARTIDOS] Contrato HTTP entre backend y frontend
// ----------------------------------------------------------------------------

export type TierDominio = 'standard' | 'premium';

export interface Candidato {
  dominio: string;
  peso: number; // 0–1 tras la normalización del orquestador
}

export interface DominioDisponible {
  dominio: string;
  pesoNormalizado: number;
  tier: TierDominio;
}

export interface ResumenConfirmacion {
  dominio: string;
  estado: 'solicitado';
  siguientePaso: 'pago';
}

export interface RespuestaGenerar {
  propuestaId: string;
  candidatos: Candidato[];
}

export interface RespuestaVerificar {
  dominios: DominioDisponible[];
}

export interface GenerarRequest {
  idea: string;
  ciudad: string;
}

export interface VerificarRequest {
  propuestaId: string;
  dominios: string[];
}

export interface ConfirmarRequest {
  propuestaId: string;
  dominio: string;
}

export interface ProvisionarRequest {
  propuestaId: string;
  dominio: string;
}

// ----------------------------------------------------------------------------
// [SOLO BACKEND] Configuración, persistencia, disponibilidad y estados
// ----------------------------------------------------------------------------

export interface Config {
  port: number;
  // Saltos de proxy a confiar para identificar al cliente real (Express trust proxy).
  // Detrás de proxies (Railway/Vercel) evita el error ERR_ERL_UNEXPECTED_X_FORWARDED_FOR.
  trustProxy: number | boolean;
  cloudflareApiToken: string;
  cloudflareAccountId: string;
  geminiApiKey: string;
  geminiModel: string;
  pocToken: string;
  databaseUrl: string;
  corsOrigin: string;
  maxVerifyCandidates: number;
}

export type EstadoDominio = 'preguntado' | 'disponible' | 'no_disponible' | 'solicitado' | 'asignado';

// Espejo de la tabla `propuestas` (schema.ts es la definición Drizzle).
export interface PropuestaRow {
  id: string;
  idea: string;
  ciudad: string;
  token: string;
  creadaEn: Date;
}

// Espejo de la tabla `dominios` (schema.ts es la definición Drizzle).
export interface DominioRow {
  id: string;
  propuestaId: string;
  dominio: string;
  peso: number;
  estado: EstadoDominio;
  tier?: TierDominio | null;
  reason?: string | null;
  preguntadoEn?: Date | null;
  resultadoEn?: Date | null;
  solicitadoEn?: Date | null;
  asignadoEn?: Date | null;
}

export interface AvailabilityResult {
  dominio: string;
  registrable: boolean;
  tier?: TierDominio;
  reason?: string;
}

// ----------------------------------------------------------------------------
// [SOLO FRONTEND] Estado de la UI (nube de palabras + lista de checkboxes)
// ----------------------------------------------------------------------------

export interface DominioItem {
  dominio: string;
  peso: number; // peso normalizado 0–1 (dimensión del tamaño en la nube)
  seleccionado: boolean;
  tier?: TierDominio;
}

export interface EventoToggle {
  dominio: string;
  seleccionado: boolean;
}
