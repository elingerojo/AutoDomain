// Algoritmo propio de generación de candidatos con peso heurístico.
// Es la base del motor híbrido: determinista y sin IA.
// Entrada { idea, ciudad }; salida ~20 candidatos { dominio, peso (0–1) }.
// Los tipos Candidato y GenerarRequest viven en backend/src/shared/models.ts.

import type { Candidato, GenerarRequest } from '../shared/models.js';

export type { Candidato, GenerarRequest };

const PREFIJOS = ['mi', 'tu', 'el', 'la', 'mundo', 'hoy', 'express', 'top', 'digital', 'local', 'centro', 'mty'];
const SUFIJOS = ['express', 'online', 'shop', 'studio', 'digital', 'web', 'store', 'hub'];
const TLDS = ['.com', '.mx', '.com.mx', '.studio', '.design', '.online', '.shop'];

const STOPWORDS = new Set([
  'de', 'la', 'el', 'los', 'las', 'un', 'una', 'unos', 'unas', 'y', 'e', 'o', 'u',
  'del', 'al', 'para', 'con', 'por', 'en', 'a', 'que', 'se', 'lo', 'como', 'mas',
  'tu', 'mis', 'sus', 'nuestro', 'nuestra', 'mi', 'negocio', 'empresa', 'tienda',
]);

// Abreviaciones comunes por ciudad (ej. Monterrey -> mty).
const ABREVIACIONES_CIUDAD: Record<string, string> = {
  monterrey: 'mty',
  mexico: 'cdmx',
  'ciudad de mexico': 'cdmx',
  guadalajara: 'gdl',
  puebla: 'pue',
  queretaro: 'qro',
  tijuana: 'tij',
  'ciudad juarez': 'cjs',
  torreon: 'trc',
  'san pedro': 'spgg',
};

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // quita acentos
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function palabrasClave(idea: string, max = 2): string[] {
  return idea
    .split(' ')
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t))
    .slice(0, max);
}

function abreviarCiudad(ciudad: string): string {
  if (!ciudad) return 'mx';
  const abrev = ABREVIACIONES_CIUDAD[ciudad];
  if (abrev) return abrev;
  // Fallback: primeras 3 letras de la primera palabra de la ciudad.
  return ciudad.split(' ')[0]?.slice(0, 3) ?? 'mx';
}

// Peso heurístico: longitud corta suma, coincidencia de keyword suma,
// extensión .com > .mx > .com.mx > premium, sufijos de marca suman.
function calcularPeso(base: string, kw: string, tld: string): number {
  let p = Math.max(0, 20 - base.length); // longitud corta suma
  if (kw && base.includes(kw)) p += 12; // coincidencia de palabra clave
  if (SUFIJOS.some((s) => base.endsWith(s))) p += 6; // sufijos de marca
  const tlds: Record<string, number> = {
    '.com': 30,
    '.mx': 26,
    '.com.mx': 24,
    '.online': 14,
    '.shop': 14,
    '.studio': 12,
    '.design': 12,
  };
  p += tlds[tld] ?? 10;
  return p;
}

export class OwnGenerator {
  constructor(private readonly tlds: string[] = TLDS) {}

  generate(input: GenerarRequest): Candidato[] {
    const idea = normalizar(input.idea);
    const ciudad = normalizar(input.ciudad);
    const kws = palabrasClave(idea);
    const kw = kws[0] ?? 'mundo';
    const kw2 = kws[1];
    const ciudadNombre = ciudad || 'ciudad';
    const ciudadAbrv = abreviarCiudad(ciudad);

    // Construcción determinista de nombres base únicos.
    const bases: string[] = [];
    const agregar = (b: string) => {
      const limpia = b.replace(/[^a-z0-9-]/g, '');
      if (limpia.length >= 3 && !bases.includes(limpia)) bases.push(limpia);
    };

    agregar(kw);
    agregar(`${kw}${ciudadNombre}`);
    agregar(`${kw}${ciudadAbrv}`);
    if (kw2) {
      agregar(`${kw}${kw2}`);
      agregar(kw2);
      agregar(`${kw2}${ciudadAbrv}`);
    }
    for (const p of PREFIJOS) agregar(`${p}${kw}`);
    for (const s of SUFIJOS) agregar(`${kw}${s}`);
    if (kw2) {
      agregar(`mi${kw2}`);
      agregar(`${kw2}online`);
    }
    agregar(`mundo${kw}`);
    agregar(`${kw}${ciudadAbrv}${ciudadNombre}`);

    // Primera pasada: mejor TLD por base (mayor peso).
    const escogidos: Candidato[] = [];
    const restantes: Candidato[] = [];
    for (const base of bases) {
      const combinaciones = this.tlds
        .map((tld) => ({ dominio: `${base}${tld}`, peso: calcularPeso(base, kw, tld) }))
        .sort((a, b) => b.peso - a.peso);
      const mejor = combinaciones[0];
      if (mejor) escogidos.push(mejor);
      restantes.push(...combinaciones.slice(1));
    }

    // Segunda pasada: rellenar hasta 20 con los siguientes TLDs.
    escogidos.sort((a, b) => b.peso - a.peso);
    restantes.sort((a, b) => b.peso - a.peso);
    const resultado: Candidato[] = [...escogidos];
    for (const candidato of restantes) {
      if (resultado.length >= 20) break;
      if (!resultado.some((c) => c.dominio === candidato.dominio)) {
        resultado.push(candidato);
      }
    }
    return resultado.slice(0, 20).sort((a, b) => b.peso - a.peso);
  }
}

export { TLDS, PREFIJOS, SUFIJOS };
