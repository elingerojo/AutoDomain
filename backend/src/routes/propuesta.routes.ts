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
    message: { error: `Demasiadas solicitudes a ${nombre}. Intenta de nuevo más tarde.` },
  });

function limpiarPalabras(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  return [...new Set(valor.filter((p): p is string => typeof p === 'string' && p.trim().length > 0).map((p) => p.trim()))];
}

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

  // POST /api/propuestas — crear (inicio de la Sección 1)
  router.post('/', async (req, res) => {
    try {
      const { idea, ciudad, categoria, palabras } = (req.body ?? {}) as Record<string, unknown>;
      if (typeof idea !== 'string' || idea.trim().length < 3) {
        res.status(400).json({ error: 'La idea de negocio es obligatoria (mínimo 3 caracteres)' });
        return;
      }
      if (typeof ciudad !== 'string' || ciudad.trim().length < 2) {
        res.status(400).json({ error: 'La ciudad es obligatoria (mínimo 2 caracteres)' });
        return;
      }
      if (typeof categoria !== 'string' || categoria.trim().length === 0) {
        res.status(400).json({ error: 'La categoría es obligatoria' });
        return;
      }
      const resultado = await service.crear({
        idea: idea.trim(),
        ciudad: ciudad.trim(),
        categoria: categoria.trim(),
        palabras: limpiarPalabras(palabras),
      });
      res.json(resultado);
    } catch (err) {
      manejarError(res, err, 'No se pudo crear la propuesta');
    }
  });

  // PATCH /api/propuestas/:id — actualizar la Sección 1 (upsert de la misma fila)
  router.patch('/:id', async (req, res) => {
    try {
      const { idea, ciudad, categoria, palabras } = (req.body ?? {}) as Record<string, unknown>;
      if (typeof idea !== 'string' || idea.trim().length < 3) {
        res.status(400).json({ error: 'La idea de negocio es obligatoria (mínimo 3 caracteres)' });
        return;
      }
      if (typeof ciudad !== 'string' || ciudad.trim().length < 2) {
        res.status(400).json({ error: 'La ciudad es obligatoria (mínimo 2 caracteres)' });
        return;
      }
      if (typeof categoria !== 'string' || categoria.trim().length === 0) {
        res.status(400).json({ error: 'La categoría es obligatoria' });
        return;
      }
      const resultado = await service.actualizar(req.params.id, {
        idea: idea.trim(),
        ciudad: ciudad.trim(),
        categoria: categoria.trim(),
        palabras: limpiarPalabras(palabras),
      });
      res.json(resultado);
    } catch (err) {
      manejarError(res, err, 'No se pudo actualizar la propuesta');
    }
  });

  // GET /api/propuestas/:id — rehidratar la sesión (retomar al recargar)
  router.get('/:id', async (req, res) => {
    try {
      const resultado = await service.rehidratar(req.params.id);
      res.json(resultado);
    } catch (err) {
      manejarError(res, err, 'No se pudo rehidratar la propuesta');
    }
  });

  // POST /api/propuestas/:id/enriquecer — botón "Con IA" (manual, ciclo 2+)
  router.post('/:id/enriquecer', limitador('enriquecer'), async (req, res) => {
    try {
      const { base } = (req.body ?? {}) as Record<string, unknown>;
      const lista = Array.isArray(base)
        ? base.filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
        : [];
      if (lista.length === 0) {
        res.status(400).json({ error: 'Se requiere la base actual de nombres para enriquecer' });
        return;
      }
      const resultado = await service.enriquecer(req.params.id, lista);
      res.json({ candidatos: resultado });
    } catch (err) {
      manejarError(res, err, 'No se pudo enriquecer con IA');
    }
  });

  // POST /api/propuestas/:id/calificar — automática (reordena por prioridad, sin recorte)
  router.post('/:id/calificar', limitador('calificar'), async (req, res) => {
    try {
      const { base } = (req.body ?? {}) as Record<string, unknown>;
      const lista = Array.isArray(base)
        ? base.filter(
            (b): b is { base: string; peso: number } =>
              typeof b === 'object' &&
              b !== null &&
              typeof (b as { base?: unknown }).base === 'string' &&
              typeof (b as { peso?: unknown }).peso === 'number',
          )
        : [];
      if (lista.length === 0) {
        res.status(400).json({ error: 'Se requiere la lista de nombres base para calificar' });
        return;
      }
      const resultado = await service.calificar(req.params.id, lista);
      res.json({ candidatos: resultado });
    } catch (err) {
      manejarError(res, err, 'No se pudo calificar');
    }
  });

  // POST /api/propuestas/:id/candidatos — guardar candidatos (Sección 2 -> 3)
  router.post('/:id/candidatos', async (req, res) => {
    try {
      const { candidatos } = (req.body ?? {}) as Record<string, unknown>;
      if (!Array.isArray(candidatos)) {
        res.status(400).json({ error: 'candidatos debe ser una lista' });
        return;
      }
      const resultado = await service.guardarCandidatos(
        req.params.id,
        candidatos as Array<{ base: string; tlds: string[]; peso: number }>,
      );
      res.json(resultado);
    } catch (err) {
      manejarError(res, err, 'No se pudieron guardar los candidatos');
    }
  });

  // POST /api/propuestas/:id/verificar — disponibilidad real en Cloudflare
  router.post('/:id/verificar', limitador('verificar'), async (req, res) => {
    try {
      const { dominios } = (req.body ?? {}) as Record<string, unknown>;
      if (!Array.isArray(dominios) || dominios.length === 0) {
        res.status(400).json({ error: 'Debes seleccionar al menos un dominio' });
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
      const resultado = await service.verificar(req.params.id, limpios);
      res.json(resultado);
    } catch (err) {
      manejarError(res, err, 'No se pudo verificar la disponibilidad');
    }
  });

  // POST /api/propuestas/:id/confirmar — marca "solicitado" (la advertencia es de UI)
  router.post('/:id/confirmar', async (req, res) => {
    try {
      const { dominio } = (req.body ?? {}) as Record<string, unknown>;
      if (typeof dominio !== 'string' || dominio.trim().length === 0) {
        res.status(400).json({ error: 'El dominio es obligatorio' });
        return;
      }
      const resultado = await service.confirmar(req.params.id, dominio.toLowerCase().trim());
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
