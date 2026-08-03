import { Router, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import type { Config } from '../config.js';
import { ConflictError, NotFoundError, PropuestaService } from '../services/propuesta.service.js';

const RE_DOMINIO = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;

// Protección contra abuso/bots en las rutas que cuestan llamadas reales
// (Cloudflare y, si hay API key, tokens de Gemini).
const limitador = (nombre: string) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 50,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: `Demasiadas solicitudes a /${nombre}. Intenta de nuevo más tarde.` },
  });

export function buildPropuestaRouter(service: PropuestaService, config: Config): Router {
  const router = Router();

  // Middleware: el enlace es público, pero requiere el POC_TOKEN (header o query).
  router.use((req, res, next) => {
    const token =
      req.header('x-poc-token') || (typeof req.query.token === 'string' ? req.query.token : undefined);
    if (token !== config.pocToken) {
      res.status(403).json({ error: 'Token no válido' });
      return;
    }
    next();
  });

  router.post('/generar', limitador('generar'), async (req, res) => {
    try {
      const { idea, ciudad } = (req.body ?? {}) as Record<string, unknown>;
      if (typeof idea !== 'string' || idea.trim().length < 3) {
        res.status(400).json({ error: 'La idea de negocio es obligatoria (mínimo 3 caracteres)' });
        return;
      }
      if (typeof ciudad !== 'string' || ciudad.trim().length < 2) {
        res.status(400).json({ error: 'La ciudad es obligatoria (mínimo 2 caracteres)' });
        return;
      }
      const resultado = await service.generar({ idea: idea.trim(), ciudad: ciudad.trim() });
      res.json(resultado);
    } catch (err) {
      manejarError(res, err, 'No se pudo generar la propuesta');
    }
  });

  router.post('/verificar', limitador('verificar'), async (req, res) => {
    try {
      const { propuestaId, dominios } = (req.body ?? {}) as Record<string, unknown>;
      if (typeof propuestaId !== 'string' || !propuestaId) {
        res.status(400).json({ error: 'propuestaId es obligatorio' });
        return;
      }
      if (!Array.isArray(dominios) || dominios.length === 0) {
        res.status(400).json({ error: 'Debes seleccionar al menos un dominio' });
        return;
      }
      if (dominios.length > config.maxVerifyCandidates) {
        res.status(400).json({ error: `Máximo ${config.maxVerifyCandidates} dominios por verificación` });
        return;
      }
      const limpios = [
        ...new Set(
          dominios
            .map((d) => (typeof d === 'string' ? d.toLowerCase().trim() : ''))
            .filter((d) => d.length > 0),
        ),
      ];
      if (limpios.length === 0) {
        res.status(400).json({ error: 'Ningún dominio válido' });
        return;
      }
      if (limpios.some((d) => !RE_DOMINIO.test(d))) {
        res.status(400).json({ error: 'Uno o más dominios no tienen un formato válido' });
        return;
      }
      const resultado = await service.verificar({ propuestaId, dominios: limpios });
      res.json(resultado);
    } catch (err) {
      manejarError(res, err, 'No se pudo verificar la disponibilidad');
    }
  });

  router.post('/confirmar', async (req, res) => {
    try {
      const { propuestaId, dominio } = (req.body ?? {}) as Record<string, unknown>;
      if (typeof propuestaId !== 'string' || !propuestaId || typeof dominio !== 'string' || !dominio) {
        res.status(400).json({ error: 'propuestaId y dominio son obligatorios' });
        return;
      }
      const resultado = await service.confirmar({ propuestaId, dominio: dominio.toLowerCase().trim() });
      res.json(resultado);
    } catch (err) {
      manejarError(res, err, 'No se pudo confirmar el dominio');
    }
  });

  return router;
}

function manejarError(res: Response, err: unknown, mensajeGenerico: string): void {
  if (err instanceof NotFoundError) {
    res.status(404).json({ error: err.message });
    return;
  }
  if (err instanceof ConflictError) {
    res.status(409).json({ error: err.message });
    return;
  }
  if (err instanceof Error) {
    console.error(`[propuesta] ${mensajeGenerico}:`, err);
    res.status(500).json({ error: `${mensajeGenerico}. Detalle: ${err.message}` });
    return;
  }
  res.status(500).json({ error: mensajeGenerico });
}
