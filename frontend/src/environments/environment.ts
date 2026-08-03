// Entorno de producción.
// IMPORTANTE: antes de desplegar en Vercel, ajusta `apiUrl` a la URL pública
// del backend en Railway (o define la variable API_URL y reemplaza este archivo).
export const environment = {
  production: true,
  apiUrl: 'https://autodomain-production.up.railway.app',
  // Token fijo del enlace público /propuesta/:token (debe coincidir con POC_TOKEN del backend).
  pocToken: 'poc-demo-001',
  // Máximo de "elegidos" de la Sección 2 y de dominios a verificar en la Sección 3
  // (debe coincidir con MAX_VERIFY_CANDIDATES del backend).
  maxElegidos: 10,
  // Tope de nombres base generados en la Sección 2 (coincide con MAX_BASES del backend).
  maxBases: 40,
  // Límite que dispara la calificación automática (coincide con GEMINI_REDUCE_LIMIT).
  geminiReduceLimit: 30,
  // Extensiones soportadas para la verificación.
  tlds: ['.com', '.mx', '.com.mx', '.studio', '.design', '.online', '.shop'],
};
