import { Component, computed, input, output } from '@angular/core';
import type { DominioItem, EventoToggle } from '../models';

// Lista de checkboxes ligada a la misma nube de palabras: el toggle en cualquiera
// actúa sobre ambos (mismo modelo de estado con Signals).
@Component({
  selector: 'app-dominio-list',
  standalone: true,
  templateUrl: './dominio-list.component.html',
  styleUrls: ['./dominio-list.component.css'],
})
export class DominioListComponent {
  readonly candidatos = input<DominioItem[]>([]);
  readonly maximo = input<number | null>(null);
  readonly toggle = output<EventoToggle>();

  readonly seleccionados = computed(() => this.candidatos().filter((c) => c.seleccionado).length);

  bloqueado(item: DominioItem): boolean {
    const max = this.maximo();
    return max !== null && !item.seleccionado && this.seleccionados() >= max;
  }

  onToggle(item: DominioItem, event: Event): void {
    const checkbox = event.target as HTMLInputElement;
    if (checkbox.checked && this.bloqueado(item)) {
      checkbox.checked = false;
      return;
    }
    this.toggle.emit({ dominio: item.dominio, seleccionado: checkbox.checked });
  }
}
