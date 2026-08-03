// Entorno de producción.
// IMPORTANTE: antes de desplegar en Vercel, ajusta `apiUrl` a la URL pública
// del backend en Railway (o define la variable API_URL y reemplaza este archivo).
export const environment = {
  production: true,
  apiUrl: 'https://autodomain-production.up.railway.app',
  // Token fijo del enlace público /propuesta/:token (debe coincidir con POC_TOKEN del backend).
  pocToken: 'poc-demo-001',
};
