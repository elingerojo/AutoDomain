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

// Candidato de la Sección 2: un NOMBRE BASE (sin extensión) con su peso 0–1.
// El visitante elige después qué TLDs verificar para cada base.
export interface CandidatoBase {
  base: string;
  peso: number; // 0–1 (heurístico en frontend; de Gemini en enriquecer/calificar)
}

// Candidato curado de la Sección 2: un nombre base con los TLDs que se quieren
// verificar para esa base. Se persiste una fila en "dominios" por cada (base, tld).
export interface DominioCurado {
  base: string;
  tlds: string[];
  peso: number; // 0–1
}

export interface DominioDisponible {
  dominio: string; // FQDN completo (base + tld)
  pesoNormalizado: number;
  tier: TierDominio;
}

export interface ResumenConfirmacion {
  dominio: string;
  estado: 'solicitado';
  siguientePaso: 'pago';
}

// --- Requests ---

export interface CrearRequest {
  idea: string;
  ciudad: string;
  categoria: string;
  palabras: string[];
}

export interface ActualizarRequest {
  idea: string;
  ciudad: string;
  categoria: string;
  palabras: string[];
}

export interface EnriquecerRequest {
  // Nombres base actuales curados por el visitante (contexto para Gemini).
  base: string[];
}

export interface CalificarRequest {
  // Nombres base actuales con su peso (para reordenar/asignar prioridad).
  base: CandidatoBase[];
}

export interface GuardarCandidatosRequest {
  candidatos: DominioCurado[];
}

export interface VerificarRequest {
  // Dominios completos (base + tld) ya persistidos en estado "candidato".
  dominios: string[];
}

export interface ConfirmarRequest {
  dominio: string;
}

export interface ProvisionarRequest {
  dominio: string;
}

// --- Responses ---

export interface RespuestaCrear {
  propuestaId: string;
}

export interface RespuestaActualizar {
  propuestaId: string;
}

export interface RespuestaEnriquecer {
  candidatos: CandidatoBase[]; // nuevos candidatos para agregar a la lista del frontend
}

export interface RespuestaCalificar {
  candidatos: CandidatoBase[]; // lista completa reordenada por prioridad
}

export interface RespuestaGuardarCandidatos {
  dominios: string[]; // dominios completos persistidos en estado "candidato"
}

export interface RespuestaVerificar {
  dominios: DominioDisponible[];
}

// Fila guardada de "dominios" para rehidratar la sesión (Sección 2/3).
export interface DominioGuardado {
  base: string;
  tld: string;
  dominio: string;
  peso: number;
  estado: EstadoDominio;
  tier?: TierDominio | null;
}

export interface RespuestaRehidratar {
  propuesta: {
    id: string;
    idea: string;
    ciudad: string;
    categoria: string;
    palabras: string[];
  };
  dominios: DominioGuardado[];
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
  // Máximo de dominios a verificar por ciclo y máximo de "elegidos" de la Sección 2.
  maxVerifyCandidates: number;
  // Tope de bases generadas en la Sección 2 (valida guardar-candidatos).
  maxBases: number;
  // Límite que dispara la calificación automática (cuando la lista de opciones lo supera).
  geminiReduceLimit: number;
}

export type EstadoDominio =
  | 'candidato'
  | 'preguntado'
  | 'disponible'
  | 'no_disponible'
  | 'solicitado'
  | 'asignado';

// Espejo de la tabla `propuestas` (schema.ts es la definición Drizzle).
export interface PropuestaRow {
  id: string;
  idea: string;
  ciudad: string;
  categoria: string;
  palabras: string[];
  token: string;
  creadaEn: Date;
}

// Espejo de la tabla `dominios` (schema.ts es la definición Drizzle).
export interface DominioRow {
  id: string;
  propuestaId: string;
  base: string;
  tld: string;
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
