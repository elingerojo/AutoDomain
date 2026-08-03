import { Component, computed, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { DominioItem, EventoToggle } from '../models';
import { WordCloudComponent } from '../word-cloud/word-cloud.component';
import { DominioListComponent } from '../dominio-list/dominio-list.component';
import { CATEGORIAS, MODISMOS_MX, categoriaPorId } from '../palabras-por-categoria';

// Sección 1 — Definir las palabras de partida.
// El visitante escribe idea + ciudad, elige UNA categoría y selecciona palabras
// de una nube sincronizada con checkboxes (categoría + idea + ciudad + modismos).
export interface DatosSeccion1 {
  idea: string;
  ciudad: string;
  categoria: string;
  palabras: string[];
}

export interface PropuestaInicial {
  idea: string;
  ciudad: string;
  categoria: string;
  palabras: string[];
}

const STOPWORDS = new Set([
  'de', 'la', 'el', 'los', 'las', 'un', 'una', 'unos', 'unas', 'y', 'e', 'o', 'u',
  'del', 'al', 'para', 'con', 'por', 'en', 'a', 'que', 'se', 'lo', 'como', 'mas',
  'tu', 'mis', 'sus', 'nuestro', 'nuestra', 'mi', 'negocio', 'empresa', 'tienda',
]);

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extraerKeywords(idea: string, max = 3): string[] {
  return normalizar(idea)
    .split(' ')
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t))
    .slice(0, max);
}

@Component({
  selector: 'app-seccion1-definir',
  standalone: true,
  imports: [FormsModule, WordCloudComponent, DominioListComponent],
  templateUrl: './seccion1-definir.component.html',
  styleUrls: ['./seccion1-definir.component.css'],
})
export class Seccion1DefinirComponent {
  // Valores a restaurar (rehidratación o regreso desde la Sección 2).
  readonly propuestaInicial = input<PropuestaInicial | null>(null);
  readonly persistiendo = input<boolean>(false);

  readonly continuar = output<DatosSeccion1>();

  readonly categorias = CATEGORIAS;

  readonly idea = signal('');
  readonly ciudad = signal('');
  readonly categoria = signal('');
  // Palabras seleccionadas por el visitante (las de partida para la Sección 2).
  readonly seleccionadas = signal<string[]>([]);

  // Nube de palabras disponible: categoría + keywords de la idea + ciudad + modismos.
  readonly palabrasDisponibles = computed<string[]>(() => {
    const set = new Set<string>();
    const cat = categoriaPorId(this.categoria());
    for (const p of cat?.palabras ?? []) set.add(p);
    for (const kw of extraerKeywords(this.idea())) set.add(kw);
    const ciudad = normalizar(this.ciudad());
    if (ciudad) {
      set.add(ciudad);
      set.add(ciudad.slice(0, 3));
    }
    for (const m of MODISMOS_MX) set.add(m);
    return [...set];
  });

  // Vista ligada (nube + checkboxes) sobre DominioItem donde "dominio" = palabra.
  readonly itemsNube = computed<DominioItem[]>(() => {
    const seleccion = new Set(this.seleccionadas());
    return this.palabrasDisponibles().map((palabra) => ({
      dominio: palabra,
      peso: 1,
      seleccionado: seleccion.has(palabra),
    }));
  });

  constructor() {
    // Restaura la selección inicial (rehidratación / regreso desde la Sección 2).
    effect(() => {
      const inicial = this.propuestaInicial();
      if (!inicial) return;
      this.idea.set(inicial.idea);
      this.ciudad.set(inicial.ciudad);
      this.categoria.set(inicial.categoria);
      this.seleccionadas.set(inicial.palabras);
    });
  }

  toggle(ev: EventoToggle): void {
    this.seleccionadas.update((actuales) =>
      ev.seleccionado
        ? [...new Set([...actuales, ev.dominio])]
        : actuales.filter((p) => p !== ev.dominio),
    );
  }

  puedeContinuar(): boolean {
    return (
      this.idea().trim().length >= 3 &&
      this.ciudad().trim().length >= 2 &&
      this.categoria().length > 0 &&
      this.seleccionadas().length > 0 &&
      !this.persistiendo()
    );
  }

  onContinuar(): void {
    if (!this.puedeContinuar()) return;
    this.continuar.emit({
      idea: this.idea().trim(),
      ciudad: this.ciudad().trim(),
      categoria: this.categoria(),
      palabras: this.seleccionadas(),
    });
  }
}
