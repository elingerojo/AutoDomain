import express from 'express';
import cors from 'cors';
import { loadConfig } from './config.js';
import { initDb } from './db/client.js';
import { OwnGenerator } from './semantic/own-generator.js';
import { GeminiAdapter } from './semantic/gemini-adapter.js';
import { Orchestrator } from './semantic/orchestrator.js';
import { CloudflareChecker } from './availability/cloudflare.checker.js';
import { PropuestaService } from './services/propuesta.service.js';
import { healthRouter } from './routes/health.routes.js';
import { buildPropuestaRouter } from './routes/propuesta.routes.js';

function main(): void {
  const config = loadConfig();

  // Neon es obligatorio para el flujo: si no hay DATABASE_URL, el arranque continúa
  // (para desarrollo local) pero los endpoints de persistencia responderán 500 con
  // un mensaje claro (ver getDb en db/client.ts).
  if (!config.databaseUrl) {
    console.warn(
      '[auto-domains] AVISO: DATABASE_URL no está definida. El POC no funciona sin Neon; ' +
        'define la variable en Railway o en tu shell antes de usar generar/verificar/confirmar.',
    );
  } else {
    initDb(config.databaseUrl);
  }

  // Motor semántico híbrido: generador propio + Gemini (opcional).
  const adaptadores = config.geminiApiKey
    ? [new GeminiAdapter(config.geminiApiKey, config.geminiModel)]
    : [];
  const orchestrator = new Orchestrator(new OwnGenerator(), adaptadores);

  // Chequeador real de disponibilidad en Cloudflare (solo domain-check, read-only).
  const checker = new CloudflareChecker({
    apiToken: config.cloudflareApiToken,
    accountId: config.cloudflareAccountId,
  });

  const service = new PropuestaService({ config, orchestrator, checker });

  const app = express();
  // Confiar en el proxy (Railway/Vercel) para que express-rate-limit identifique al
  // cliente real (evita ERR_ERL_UNEXPECTED_X_FORWARDED_FOR).
  app.set('trust proxy', config.trustProxy);
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json({ limit: '100kb' }));

  app.use(healthRouter);

  const routerPropuesta = buildPropuestaRouter(service, config);
  app.use('/api/propuesta', routerPropuesta);

  // Fin visible del POC: el aprovisionamiento no está implementado.
  // En el MVP, tras el pago, este endpoint marcaría el dominio como "asignado"
  // y detonaría compra/DNS/Vercel/correo.
  app.post('/api/provisionar', (_req, res) => {
    res.status(501).json({
      error: 'Not Implemented',
      mensaje:
        'El aprovisionamiento no está implementado en esta versión (POC). ' +
        'En el MVP, tras el pago, este endpoint marcaría el dominio como "asignado" ' +
        'y detonaría la compra, la zona DNS, el despliegue del template y el correo.',
      siguientePaso: 'pago',
    });
  });

  // Fallback 404 para rutas desconocidas.
  app.use((_req, res) => {
    res.status(404).json({ error: 'Ruta no encontrada' });
  });

  app.listen(config.port, () => {
    console.log(`[auto-domains] Backend escuchando en http://localhost:${config.port}`);
  });
}

main();
