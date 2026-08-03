// Configuración central del backend: lectura de variables de entorno.
// No se usa dotenv: las variables provienen de Vercel/Railway en producción
// y hay valores por defecto hardcodeados para desarrollo local.
// Los secretos (tokens, DATABASE_URL) quedan vacíos por defecto y se validan
// al momento de usarlos (con mensajes claros) para no bloquear el arranque.
// El tipo Config vive en backend/src/shared/models.ts (sección SOLO BACKEND).

import type { Config } from './shared/models.js';

export type { Config };

// Valores por defecto para desarrollo local (sin .env).
const DEFAULTS = {
  port: 3000,
  pocToken: 'poc-demo-001',
  corsOrigin: 'http://localhost:4200',
  geminiModel: 'gemini-3.5-flash-lite',
  maxVerifyCandidates: 10,
  maxBases: 40,
  geminiReduceLimit: 30,
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const port = Number(env.PORT ?? DEFAULTS.port);
  if (Number.isNaN(port) || port <= 0) {
    throw new Error(`PORT inválido: "${env.PORT}". Debe ser un número positivo.`);
  }

  const maxVerifyCandidates = Number(env.MAX_VERIFY_CANDIDATES ?? DEFAULTS.maxVerifyCandidates);
  if (Number.isNaN(maxVerifyCandidates) || maxVerifyCandidates <= 0 || maxVerifyCandidates > 20) {
    throw new Error(
      `MAX_VERIFY_CANDIDATES inválido: "${env.MAX_VERIFY_CANDIDATES}". Debe estar entre 1 y 20.`,
    );
  }

  const maxBases = Number(env.MAX_BASES ?? DEFAULTS.maxBases);
  if (Number.isNaN(maxBases) || maxBases <= 0 || maxBases > 100) {
    throw new Error(`MAX_BASES inválido: "${env.MAX_BASES}". Debe estar entre 1 y 100.`);
  }

  const geminiReduceLimit = Number(env.GEMINI_REDUCE_LIMIT ?? DEFAULTS.geminiReduceLimit);
  if (Number.isNaN(geminiReduceLimit) || geminiReduceLimit <= 0) {
    throw new Error(`GEMINI_REDUCE_LIMIT inválido: "${env.GEMINI_REDUCE_LIMIT}". Debe ser un número positivo.`);
  }

  // trust proxy: número de saltos, 'true' o 'false' (default 1 = confiar en el proxy directo).
  const trustProxyRaw = env.TRUST_PROXY ?? '1';
  let trustProxy: number | boolean;
  if (trustProxyRaw === 'true') {
    trustProxy = true;
  } else if (trustProxyRaw === 'false') {
    trustProxy = false;
  } else {
    trustProxy = Number(trustProxyRaw);
    if (Number.isNaN(trustProxy) || trustProxy < 0) {
      throw new Error(`TRUST_PROXY inválido: "${trustProxyRaw}". Usa un número de saltos, 'true' o 'false'.`);
    }
  }

  return {
    port,
    trustProxy,
    cloudflareApiToken: env.CLOUDFLARE_API_TOKEN ?? '',
    cloudflareAccountId: env.CLOUDFLARE_ACCOUNT_ID ?? '',
    geminiApiKey: env.GEMINI_API_KEY ?? '',
    geminiModel: env.GEMINI_MODEL || DEFAULTS.geminiModel,
    pocToken: env.POC_TOKEN || DEFAULTS.pocToken,
    databaseUrl: env.DATABASE_URL ?? '',
    corsOrigin: env.CORS_ORIGIN || DEFAULTS.corsOrigin,
    maxVerifyCandidates,
    maxBases,
    geminiReduceLimit,
  };
}
