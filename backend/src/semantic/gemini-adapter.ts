import { GoogleGenAI } from '@google/genai';
import type { AiAdapter, Candidato, GenerarRequest } from './ai-adapter.js';

// Prompt estricto: devuelve JSON estructurado con peso por candidato.
const PROMPT = `Eres un experto en naming de dominios. A partir de la idea de negocio y la ciudad, genera entre 10 y 20 candidatos de dominio creativos, cortos y memorables.
Responde ÚNICAMENTE con JSON válido con esta forma exacta:
{ "candidatos": [ { "dominio": "ejemplo.com", "peso": 90 }, ... ] }
Donde "peso" es un entero entre 0 y 100 que indica qué tan recomendable es el candidato para esa idea (100 = ideal).
Reglas:
- Solo letras minúsculas, números y guiones en el nombre; siempre con extensión válida (.com, .mx, .com.mx, .studio, .design, .online, .shop).
- Combina palabras clave de la idea con prefijos/sufijos y la ciudad cuando aporte.
- No incluyas markdown ni texto adicional, solo el JSON.

Idea de negocio: {idea}
Ciudad: {ciudad}`;

function extraerJson(texto: string): unknown {
  // Tolera bloques ```json ... ``` y texto circundante.
  const conBloque = texto.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidato = conBloque ? conBloque[1] : texto;
  const inicio = candidato.indexOf('{');
  const fin = candidato.lastIndexOf('}');
  if (inicio === -1 || fin === -1) throw new Error('No se encontró JSON en la respuesta de Gemini');
  return JSON.parse(candidato.slice(inicio, fin + 1));
}

export class GeminiAdapter implements AiAdapter {
  readonly nombre = 'gemini';

  constructor(
    private readonly apiKey: string,
    private readonly model: string,
  ) {}

  async generateCandidates(input: GenerarRequest): Promise<Candidato[]> {
    const ai = new GoogleGenAI({ apiKey: this.apiKey });
    const prompt = PROMPT.replace('{idea}', input.idea).replace('{ciudad}', input.ciudad);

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

    const json = extraerJson(texto) as { candidatos?: Array<{ dominio?: unknown; peso?: unknown }> };
    if (!json || !Array.isArray(json.candidatos)) {
      throw new Error('La respuesta de Gemini no tiene el formato esperado (candidatos[])');
    }

    const candidatos: Candidato[] = [];
    for (const item of json.candidatos) {
      const dominio = typeof item.dominio === 'string' ? item.dominio.trim().toLowerCase() : '';
      const peso = typeof item.peso === 'number' && Number.isFinite(item.peso) ? item.peso : 50;
      if (dominio) candidatos.push({ dominio, peso: Math.min(100, Math.max(0, peso)) });
    }
    if (candidatos.length === 0) throw new Error('Gemini devolvió cero candidatos válidos');

    return candidatos;
  }
}
