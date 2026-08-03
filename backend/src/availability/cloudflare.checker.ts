import type { AvailabilityChecker, AvailabilityResult } from './checker.interface.js';

// Implementación real del chequeador contra el endpoint de disponibilidad del
// Registrar API de Cloudflare (documentado en plans/external/Cloudflare-API-domain-availability.rtf):
//   POST /accounts/{account_id}/registrar/domain-check
// Guardrail: domain-check es read-only (no crea, modifica ni reserva nada).
// Está prohibido llamar endpoints de compra/zonas/DNS.

interface CloudflareDomain {
  name: string;
  registrable: boolean;
  tier?: 'standard' | 'premium';
  reason?: string;
}

interface CloudflareResponse {
  success: boolean;
  errors?: Array<{ code: number; message: string }>;
  result?: { domains?: CloudflareDomain[] };
}

const BASE_URL = 'https://api.cloudflare.com/client/v4';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function chunks<T>(arr: T[], tamano: number): T[][] {
  const resultado: T[][] = [];
  for (let i = 0; i < arr.length; i += tamano) resultado.push(arr.slice(i, i + tamano));
  return resultado;
}

export class CloudflareChecker implements AvailabilityChecker {
  constructor(
    private readonly opts: {
      apiToken: string;
      accountId: string;
      batchSize?: number; // 3–5 concurrentes por lote
      pauseMs?: number; // pausa pequeña entre lotes
      maxRetries?: number; // reintentos con backoff exponencial en 429/5xx
    },
  ) {}

  async checkMany(dominios: string[]): Promise<AvailabilityResult[]> {
    if (!this.opts.apiToken || !this.opts.accountId) {
      throw new Error(
        'CLOUDFLARE_API_TOKEN y CLOUDFLARE_ACCOUNT_ID son obligatorios para verificar disponibilidad. ' +
          'Configúralos como variables de entorno (Railway/Vercel o tu shell).',
      );
    }
    const batchSize = this.opts.batchSize ?? 5;
    const resultados: AvailabilityResult[] = [];
    const lotes = chunks(dominios, batchSize);

    for (let i = 0; i < lotes.length; i++) {
      const lote = lotes[i];
      resultados.push(...(await this.checkBatch(lote)));
      if (i < lotes.length - 1) await sleep(this.opts.pauseMs ?? 250);
    }

    // Los dominios malformados pueden omitirse en la respuesta de Cloudflare:
    // se tratan como no disponibles con reason 'invalid_or_omitted'.
    const vistos = new Set(resultados.map((r) => r.dominio));
    for (const dominio of dominios) {
      if (!vistos.has(dominio)) {
        resultados.push({ dominio, registrable: false, reason: 'invalid_or_omitted' });
      }
    }
    return resultados;
  }

  private async checkBatch(dominios: string[]): Promise<AvailabilityResult[]> {
    const url = `${BASE_URL}/accounts/${this.opts.accountId}/registrar/domain-check`;
    const maxRetries = this.opts.maxRetries ?? 3;

    for (let intento = 0; intento <= maxRetries; intento++) {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.opts.apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ domains: dominios }),
      });

      // Retry/backoff exponencial en 429 y 5xx.
      if ((res.status === 429 || res.status >= 500) && intento < maxRetries) {
        const espera = 1000 * 2 ** intento;
        console.warn(`[cloudflare] Estado ${res.status} (intento ${intento + 1}); reintentando en ${espera}ms`);
        await sleep(espera);
        continue;
      }

      if (!res.ok) {
        throw new Error(`Cloudflare domain-check respondió ${res.status}: ${await res.text()}`);
      }

      const data = (await res.json()) as CloudflareResponse;
      if (!data.success) {
        const mensaje = data.errors?.map((e) => e.message).join('; ') || 'respuesta sin éxito';
        throw new Error(`Cloudflare domain-check devolvió error: ${mensaje}`);
      }

      // Mapeo a la máquina de estados:
      // registrable: true  -> disponible (persistir tier)
      // registrable: false -> no_disponible (persistir reason)
      return (data.result?.domains ?? []).map((d) => ({
        dominio: d.name,
        registrable: d.registrable,
        tier: d.registrable ? (d.tier ?? 'standard') : undefined,
        reason: d.registrable ? undefined : (d.reason ?? 'invalid_or_omitted'),
      }));
    }

    throw new Error('Cloudflare domain-check: se agotaron los reintentos');
  }
}
