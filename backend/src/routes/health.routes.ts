import { Router } from 'express';
import { checkConnection } from '../db/client.js';

// GET /health: estado del backend + estado de conexión a Neon (requerida para el flujo).
export const healthRouter = Router();

healthRouter.get('/health', async (_req, res) => {
  const dbOk = await checkConnection();
  res.status(200).json({
    status: dbOk ? 'ok' : 'degraded',
    db: dbOk ? 'ok' : 'error',
    timestamp: new Date().toISOString(),
  });
});
