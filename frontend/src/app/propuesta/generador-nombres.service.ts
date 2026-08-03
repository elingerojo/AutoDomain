import { Injectable } from '@angular/core';
import { uniqueNamesGenerator } from 'unique-names-generator';
import { MODISMOS_MX } from './palabras-por-categoria';

// Generador de nombres base en el CLIENTE (Sección 2) con unique-names-generator.
// Las palabras seleccionadas en la Sección 1 se convierten en los diccionarios
// fijos que el algoritmo combina (con modismos mexicanos como potenciadores).
// El visitante NO arma los nombres a mano: el algoritmo elige las combinaciones
// y luego el visitante edita/ajusta el texto de cada base.

export interface BaseGenerada {
  base: string;
  peso: number; // peso heurístico 0–1 (dimensión de la nube en la Sección 2)
}

function normalizar(palabra: string): string {
  return palabra
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // quita acentos
    .replace(/[^a-z0-9-]/g, '');
}

@Injectable({ providedIn: 'root' })
export class GeneradorNombresService {
  // Genera hasta `cantidad` nombres base únicos combinando las palabras
  // seleccionadas (dictionary) con los modismos. Incluye las palabras sueltas.
  generarBases(palabrasSeleccionadas: string[], cantidad: number): BaseGenerada[] {
    const palabras = [...new Set(palabrasSeleccionadas.map(normalizar).filter((p) => p.length >= 3))];

    // Fallback si no hay palabras seleccionadas (no debería ocurrir desde la Sección 1).
    const diccionario = palabras.length > 0 ? palabras : ['mundo', 'negocio', 'tienda'];
    const cierres = [...new Set([...diccionario, ...MODISMOS_MX])];

    const bases = new Set<string>();
    // Palabras sueltas del diccionario.
    for (const p of diccionario) bases.add(p);

    // Combinaciones de 2 partes: palabra + (palabra | modismo).
    let intentos = 0;
    const maxIntentos = cantidad * 60;
    while (bases.size < cantidad && intentos < maxIntentos) {
      intentos++;
      const nombre = uniqueNamesGenerator({
        dictionaries: [diccionario, cierres],
        separator: '',
        length: 2,
        style: 'lowerCase',
      });
      const limpio = normalizar(nombre);
      if (limpio.length >= 3 && limpio.length <= 63) bases.add(limpio);
    }

    const lista = [...bases].slice(0, cantidad);
    return this.aplicarPeso(lista, diccionario);
  }

  // Peso heurístico: longitud corta suma, contiene palabra clave del diccionario
  // suma, cierra con modismo de marca suma. Se normaliza a 0–1 dentro del lote.
  private aplicarPeso(bases: string[], diccionario: string[]): BaseGenerada[] {
    const crudos = bases.map((base) => {
      const longitud = Math.max(0, 25 - base.length);
      const clave = diccionario.some((p) => base.includes(p)) ? 20 : 0;
      const modismo = MODISMOS_MX.some((m) => base.endsWith(m)) ? 8 : 0;
      return { base, crudo: longitud + clave + modismo };
    });
    const max = Math.max(...crudos.map((c) => c.crudo), 1);
    return crudos
      .map((c) => ({ base: c.base, peso: Math.round((c.crudo / max) * 100) / 100 }))
      .sort((a, b) => b.peso - a.peso);
  }
}
