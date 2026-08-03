import { GoogleGenAI } from '@google/genai';
import type { AiAdapter, CalificarInput, EnriquecerInput } from './ai-adapter.js';
import type { CandidatoBase } from '../shared/models.js';

// ----------------------------------------------------------------------------
// ENRIQUECER (botón "Con IA", manual): agrega NUEVOS candidatos de nombre base
// con peso. Se enfoca en variaciones textuales ingeniosas de alto valor semántico.
// ----------------------------------------------------------------------------
const PROMPT_ENRIQUECER = `Eres un experto en naming de dominios en México. El visitante ya eligió una base de nombres candidatos para su negocio y quiere MÁS opciones creativas y de alto valor semántico, con variaciones textuales ingeniosas (por ejemplo recortar, combinar o fusionar palabras: 'peraapp' -> 'perapp').
Genera entre 8 y 15 NUEVOS nombres BASE (sin extensión, solo minúsculas, números y guiones), distintos de los ya elegidos.
Responde ÚNICAMENTE con JSON válido con esta forma exacta:
{ "candidatos": [ { "base": "perapp", "peso": 90 }, ... ] }
Donde "peso" es un entero entre 0 y 100 que indica qué tan recomendable es ese nombre base para la idea (100 = ideal).

Idea de negocio: {idea}
Ciudad: {ciudad}
Categoría: {categoria}
Palabras seleccionadas por el visitante: {palabras}
Nombres base ya elegidos: {base}
No repitas ningún nombre ya elegido. No incluyas markdown ni texto adicional, solo el JSON.`;

// ----------------------------------------------------------------------------
// CALIFICAR (automática): asigna peso y REORDENA la lista actual de nombres base
// por prioridad, SIN recortarla. Se usa para reducir el esfuerzo del visitante
// al ver primero las mejores opciones.
// ----------------------------------------------------------------------------
const PROMPT_CALIFICAR = `Eres un experto en naming de dominios en México. Recibes una lista de nombres base candidatos para un negocio y debes calificar cada uno según su valor semántico y su ingenio textual (variaciones textuales drásticas pero buenas).
Asigna a cada nombre base un "peso" (entero 0-100, 100 = ideal) y responde REORDENADO de mayor a menor prioridad.
Responde ÚNICAMENTE con JSON válido con esta forma exacta:
{ "candidatos": [ { "base": "perapp", "peso": 95 }, ... ] }
Deben aparecer TODOS los nombres base recibidos, sin agregar ni eliminar ninguno.

Idea de negocio: {idea}
Ciudad: {ciudad}
Categoría: {categoria}
Palabras seleccionadas por el visitante: {palabras}
Nombres base a calificar: {base}
No incluyas markdown ni texto adicional, solo el JSON.`;

function extraerJson(texto: string): unknown {
  // Tolera bloques ```json ... ``` y texto circundante.
  const conBloque = texto.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidato = conBloque ? conBloque[1] : texto;
  const inicio = candidato.indexOf('{');
  const fin = candidato.lastIndexOf('}');
  if (inicio === -1 || fin === -1) throw new Error('No se encontró JSON en la respuesta de Gemini');
  return JSON.parse(candidato.slice(inicio, fin + 1));
}

function contexto(input: EnriquecerInput | CalificarInput): Record<string, string> {
  return {
    idea: input.idea,
    ciudad: input.ciudad,
    categoria: input.categoria,
    palabras: input.palabras.length > 0 ? input.palabras.join(', ') : '(ninguna)',
  };
}

function normalizarBase(texto: string): string {
  return texto
    .toLowerCase()
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/\s+/g, '')
    // Quita extensiones si el modelo las agregó por error (ej. ".com").
    .replace(/\.(com|mx|com\.mx|studio|design|online|shop)$/i, '')
    .replace(/[^a-z0-9-]/g, '');
}

function parsearBaseCandidatos(texto: string): CandidatoBase[] {
  const json = extraerJson(texto) as { candidatos?: Array<{ base?: unknown; peso?: unknown }> };
  if (!json || !Array.isArray(json.candidatos)) {
    throw new Error('La respuesta de Gemini no tiene el formato esperado (candidatos[])');
  }
  const candidatos: CandidatoBase[] = [];
  for (const item of json.candidatos) {
    const base = typeof item.base === 'string' ? normalizarBase(item.base) : '';
    const peso = typeof item.peso === 'number' && Number.isFinite(item.peso) ? item.peso : 50;
    if (base.length >= 3 && base.length <= 63) {
      candidatos.push({ base, peso: Math.min(100, Math.max(0, peso)) });
    }
  }
  return candidatos;
}

export class GeminiAdapter implements AiAdapter {
  readonly nombre = 'gemini';

  constructor(
    private readonly apiKey: string,
    private readonly model: string,
  ) {}

  async enriquecer(input: EnriquecerInput): Promise<CandidatoBase[]> {
    const prompt = PROMPT_ENRIQUECER
      .replace('{idea}', input.idea)
      .replace('{ciudad}', input.ciudad)
      .replace('{categoria}', input.categoria)
      .replace('{palabras}', contexto(input).palabras)
      .replace('{base}', input.base.length > 0 ? input.base.join(', ') : '(ninguno)');

    const texto = await this.consultar(prompt);
    const candidatos = parsearBaseCandidatos(texto);

    // Evita devolver nombres ya elegidos (dedupe defensivo contra el prompt).
    const yaElegidos = new Set(input.base.map(normalizarBase));
    const nuevos = candidatos.filter((c) => !yaElegidos.has(c.base));
    if (nuevos.length === 0) throw new Error('Gemini no devolvió candidatos nuevos válidos');
    return nuevos;
  }

  async calificar(input: CalificarInput): Promise<CandidatoBase[]> {
    const prompt = PROMPT_CALIFICAR
      .replace('{idea}', input.idea)
      .replace('{ciudad}', input.ciudad)
      .replace('{categoria}', input.categoria)
      .replace('{palabras}', contexto(input).palabras)
      .replace(
        '{base}',
        input.base.length > 0
          ? input.base.map((c) => `${c.base} (peso actual ${Math.round(c.peso * 100)})`).join(', ')
          : '(ninguno)',
      );

    const texto = await this.consultar(prompt);
    const calificados = parsearBaseCandidatos(texto);

    // Devuelve la lista completa calificada; si faltara algún nombre, se conserva
    // con su peso original al final (nunca se pierde una opción del visitante).
    const recibidos = new Set(calificados.map((c) => c.base));
    const faltantes = input.base.filter((c) => !recibidos.has(c.base));
    return [...calificados, ...faltantes];
  }

  private async consultar(prompt: string): Promise<string> {
    const ai = new GoogleGenAI({ apiKey: this.apiKey });
    const respuesta = await ai.models.generateContent({
      model: this.model,
      contents: prompt,
      config: {
        temperature: 0.8,
        responseMimeType: 'application/json',
      },
    });
    const texto = respuesta.text;
    if (!texto) throw new Error('Gemini no devolvió texto');
    return texto;
  }
}
