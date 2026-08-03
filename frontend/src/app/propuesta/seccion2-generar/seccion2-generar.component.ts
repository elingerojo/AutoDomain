import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { PropuestaService, type PeticionCalificar, type PeticionEnriquecer, type PeticionGuardar } from '../propuesta.service';
import { GeneradorNombresService } from '../generador-nombres.service';
import type { CandidatoEditable, DominioCurado, DominioGuardado } from '../models';

// Sección 2 — Ciclo de generación y edición de nombres base.
// - La generación corre en el frontend con unique-names-generator (las palabras
//   seleccionadas en la Sección 1 son los diccionarios).
// - El visitante edita el texto de cada base, elige TLDs múltiples y marca
//   "elegidos" (máx N = maxElegidos). Avance bloqueado si excede N.
// - Botón "Con IA" (enriquecer con Gemini) visible desde el 2.º ciclo.
// - Calificación automática (reordenar por prioridad) cuando la lista supera el
//   límite configurable (geminiReduceLimit), sin recortar opciones.

const ESTADO_CARGANDO = new Set(['loading', 'reloading']);

function sanearBase(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 63);
}

@Component({
  selector: 'app-seccion2-generar',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './seccion2-generar.component.html',
  styleUrls: ['./seccion2-generar.component.css'],
})
export class Seccion2GenerarComponent {
  readonly propuestaId = input<string | null>(null);
  readonly palabrasSeleccionadas = input<string[]>([]);
  // Candidatos restaurados al rehidratar (filas en estado "candidato").
  readonly candidatosIniciales = input<DominioGuardado[]>([]);
  // Versión de la Sección 1: al cambiar, se regenera la lista desde cero.
  readonly reiniciar = input(0);

  readonly regresar = output<void>();
  // Emite los candidatos curados (elegidos con sus TLDs) al pasar a la Sección 3.
  readonly guardado = output<DominioCurado[]>();

  private readonly service = inject(PropuestaService);
  private readonly generador = inject(GeneradorNombresService);

  readonly maxBases = environment.maxBases;
  readonly maxElegidos = environment.maxElegidos;
  readonly geminiReduceLimit = environment.geminiReduceLimit;
  readonly tlds = environment.tlds;

  // Estado local de la Sección 2.
  readonly candidatos = signal<CandidatoEditable[]>([]);
  // Número de ciclos de generación (el botón "Con IA" aparece desde el ciclo 2).
  readonly ciclo = signal(0);
  readonly generando = signal(false);
  readonly aviso = signal<string | null>(null);

  // Peticiones de IA y guardado.
  readonly peticionEnriquecer = signal<PeticionEnriquecer | null>(null);
  readonly recursoEnriquecer = this.service.enriquecer(this.peticionEnriquecer);

  readonly peticionCalificar = signal<PeticionCalificar | null>(null);
  readonly recursoCalificar = this.service.calificar(this.peticionCalificar);

  readonly peticionGuardar = signal<PeticionGuardar | null>(null);
  readonly recursoGuardar = this.service.guardarCandidatos(this.peticionGuardar);
  // Candidatos que se están guardando (para emitirlos al Sección 3 al resolverse).
  private readonly curadosEnviados = signal<DominioCurado[]>([]);

  readonly enriqueciendo = computed(() => ESTADO_CARGANDO.has(this.recursoEnriquecer.status()));
  readonly calificando = computed(() => ESTADO_CARGANDO.has(this.recursoCalificar.status()));
  readonly guardando = computed(() => ESTADO_CARGANDO.has(this.recursoGuardar.status()));

  readonly elegidos = computed(() => this.candidatos().filter((c) => c.elegido).length);
  readonly excedeMaximo = computed(() => this.elegidos() > this.maxElegidos);
  readonly hayConIa = computed(() => this.ciclo() >= 2);
  readonly puedeGuardar = computed(
    () =>
      !!this.propuestaId() &&
      this.elegidos() >= 1 &&
      !this.excedeMaximo() &&
      !this.guardando() &&
      !this.calificando() &&
      !this.enriqueciendo(),
  );

  constructor() {
    // Generación (ciclo 1) al completar la Sección 1; se regenera desde cero
    // cada vez que el visitante cambia y re-envía la Sección 1 (reiniciar > 0).
    effect(() => {
      const v = this.reiniciar();
      const palabras = this.palabrasSeleccionadas();
      const id = this.propuestaId();
      if (v > 0 && palabras.length > 0 && id) {
        this.candidatos.set([]);
        this.ciclo.set(0);
        this.generarRonda();
      }
    });

    // Restaura candidatos curados al rehidratar (sin regenerar).
    effect(() => {
      const iniciales = this.candidatosIniciales();
      if (iniciales.length > 0 && this.candidatos().length === 0) {
        this.candidatos.set(this.agruparGuardados(iniciales));
      }
    });

    // Enriquecer (Con IA) resuelto: agrega los nuevos candidatos a la lista.
    effect(() => {
      if (this.recursoEnriquecer.status() === 'resolved') {
        const nuevos = this.recursoEnriquecer.value()?.candidatos ?? [];
        if (nuevos.length > 0) {
          this.agregarBases(nuevos.map((c) => ({ base: c.base, peso: c.peso })));
          this.aviso.set(null);
          // Si la lista vuelve a superar el límite, se reordena automáticamente.
          this.revisarCalificacionAutomatica();
        }
        this.peticionEnriquecer.set(null);
      } else if (this.recursoEnriquecer.status() === 'error') {
        this.aviso.set(this.mensajeError(this.recursoEnriquecer.error(), 'No se pudo enriquecer con IA'));
        this.peticionEnriquecer.set(null);
      }
    });

    // Calificar resuelto: reordena por prioridad sin recortar.
    effect(() => {
      if (this.recursoCalificar.status() === 'resolved') {
        const ordenados = this.recursoCalificar.value()?.candidatos ?? [];
        if (ordenados.length > 0) {
          this.aplicarOrden(ordenados);
        }
        this.peticionCalificar.set(null);
      } else if (this.recursoCalificar.status() === 'error') {
        this.aviso.set(this.mensajeError(this.recursoCalificar.error(), 'No se pudo calificar'));
        this.peticionCalificar.set(null);
      }
    });

    // Guardado resuelto: emite los candidatos curados para pasar a la Sección 3.
    effect(() => {
      if (this.recursoGuardar.status() === 'resolved') {
        const curados = this.curadosEnviados();
        this.peticionGuardar.set(null);
        if (curados.length > 0) this.guardado.emit(curados);
      } else if (this.recursoGuardar.status() === 'error') {
        this.aviso.set(this.mensajeError(this.recursoGuardar.error(), 'No se pudieron guardar los candidatos'));
        this.peticionGuardar.set(null);
      }
    });
  }

  // --- Generación (frontend) ---

  generarRonda(): void {
    const palabras = this.palabrasSeleccionadas();
    if (palabras.length === 0) return;
    this.generando.set(true);
    this.aviso.set(null);
    // Pequeña pausa para dar feedback visual (el cálculo es síncrono).
    setTimeout(() => {
      const bases = this.generador.generarBases(palabras, this.maxBases);
      this.agregarBases(bases);
      this.ciclo.update((c) => c + 1);
      this.generando.set(false);
      this.revisarCalificacionAutomatica();
    }, 150);
  }

  regenerar(): void {
    this.generarRonda();
  }

  // Agrega nuevas bases a la lista (dedupe) y descarta las que excedan el tope.
  private agregarBases(nuevas: Array<{ base: string; peso: number }>): void {
    this.candidatos.update((actuales) => {
      const porBase = new Map(actuales.map((c) => [c.base, c]));
      for (const n of nuevas) {
        const base = sanearBase(n.base);
        if (base.length >= 3 && !porBase.has(base)) {
          porBase.set(base, { base, peso: n.peso, tlds: [], elegido: false });
        }
      }
      let lista = [...porBase.values()];
      // Conserva los elegidos siempre; recorta los no elegidos de menor peso.
      if (lista.length > this.maxBases) {
        const elegidos = lista.filter((c) => c.elegido);
        const noElegidos = lista
          .filter((c) => !c.elegido)
          .sort((a, b) => b.peso - a.peso);
        lista = [...elegidos, ...noElegidos].slice(0, Math.max(this.maxBases, elegidos.length));
      }
      return lista.sort((a, b) => b.peso - a.peso);
    });
  }

  private aplicarOrden(ordenados: Array<{ base: string; peso: number }>): void {
    const orden = new Map(ordenados.map((c, i) => [c.base, { peso: c.peso, idx: i }]));
    this.candidatos.update((actuales) =>
      actuales
        .map((c) => {
          const o = orden.get(c.base);
          return o ? { ...c, peso: o.peso, __idx: o.idx } : { ...c, __idx: Number.MAX_SAFE_INTEGER };
        })
        .sort((a, b) => a.__idx - b.__idx)
        .map(({ __idx: _omit, ...c }) => c as CandidatoEditable),
    );
  }

  // Reordena automáticamente (Gemini) si la lista supera el límite configurable.
  private revisarCalificacionAutomatica(): void {
    const id = this.propuestaId();
    if (!id) return;
    if (this.candidatos().length > this.geminiReduceLimit && !this.calificando()) {
      this.aviso.set('Ordenando las opciones por prioridad con IA…');
      this.peticionCalificar.set({
        id,
        base: this.candidatos().map((c) => ({ base: c.base, peso: c.peso })),
      });
    }
  }

  // --- Edición ---

  onEditarBase(c: CandidatoEditable, valor: string): void {
    const base = sanearBase(valor);
    this.candidatos.update((lista) =>
      lista.map((x) => (x.base === c.base ? { ...x, base: base || x.base } : x)),
    );
  }

  onToggleTld(c: CandidatoEditable, tld: string): void {
    this.candidatos.update((lista) =>
      lista.map((x) => {
        if (x.base !== c.base) return x;
        const tiene = x.tlds.includes(tld);
        return { ...x, tlds: tiene ? x.tlds.filter((t) => t !== tld) : [...x.tlds, tld] };
      }),
    );
  }

  onToggleElegido(c: CandidatoEditable): void {
    this.aviso.set(null);
    this.candidatos.update((lista) =>
      lista.map((x) => (x.base === c.base ? { ...x, elegido: !x.elegido } : x)),
    );
  }

  onDescartar(c: CandidatoEditable): void {
    this.candidatos.update((lista) => lista.filter((x) => x.base !== c.base));
  }

  // --- IA manual (Con IA) ---

  onEnriquecer(): void {
    const id = this.propuestaId();
    if (!id || this.enriqueciendo()) return;
    this.aviso.set(null);
    this.peticionEnriquecer.set({
      id,
      base: this.candidatos().map((c) => c.base),
    });
  }

  // --- Guardado (Sección 2 -> 3) ---

  onGuardar(): void {
    const id = this.propuestaId();
    if (!id || !this.puedeGuardar()) return;
    this.aviso.set(null);
    const curados: DominioCurado[] = this.candidatos()
      .filter((c) => c.elegido)
      .map((c) => ({ base: c.base, tlds: c.tlds, peso: c.peso }));
    this.curadosEnviados.set(curados);
    this.peticionGuardar.set({ id, candidatos: curados });
  }

  // --- Utilidades ---

  tieneTld(c: CandidatoEditable, tld: string): boolean {
    return c.tlds.includes(tld);
  }

  private agruparGuardados(guardados: DominioGuardado[]): CandidatoEditable[] {
    const mapa = new Map<string, CandidatoEditable>();
    for (const g of guardados) {
      if (g.estado !== 'candidato') continue;
      const previo = mapa.get(g.base);
      if (previo) {
        if (!previo.tlds.includes(g.tld)) previo.tlds.push(g.tld);
      } else {
        mapa.set(g.base, { base: g.base, peso: g.peso, tlds: [g.tld], elegido: true });
      }
    }
    return [...mapa.values()].sort((a, b) => b.peso - a.peso);
  }

  private mensajeError(err: unknown, fallback: string): string {
    const cuerpo = (err as { error?: { error?: string } })?.error?.error;
    return cuerpo || fallback;
  }
}
