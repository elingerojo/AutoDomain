import { Component, computed, input, output } from '@angular/core';
import type { DominioItem, EventoToggle } from '../models';

// Nube de palabras: cada candidato se muestra con tamaño proporcional a su peso.
// Al hacer clic se selecciona y cambia de color (toggle del checkbox subyacente).
@Component({
  selector: 'app-word-cloud',
  standalone: true,
  templateUrl: './word-cloud.component.html',
  styleUrls: ['./word-cloud.component.css'],
})
export class WordCloudComponent {
  readonly candidatos = input<DominioItem[]>([]);
  // Límite de selección (null = sin límite). Al alcanzarlo se bloquean los demás.
  readonly maximo = input<number | null>(null);
  readonly toggle = output<EventoToggle>();

  readonly seleccionados = computed(() => this.candidatos().filter((c) => c.seleccionado).length);

  // Tamaño de fuente acotado (0.9rem – 2.2rem) según el peso normalizado.
  tamanoFuente(peso: number): string {
    const minimo = 0.9;
    const maximo = 2.2;
    return `${(minimo + peso * (maximo - minimo)).toFixed(2)}rem`;
  }

  bloqueado(item: DominioItem): boolean {
    const max = this.maximo();
    return max !== null && !item.seleccionado && this.seleccionados() >= max;
  }

  onClick(item: DominioItem): void {
    if (this.bloqueado(item)) return;
    this.toggle.emit({ dominio: item.dominio, seleccionado: !item.seleccionado });
  }
}
