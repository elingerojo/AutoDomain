import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { PropuestaService, type PeticionConfirmar, type PeticionVerificar } from '../propuesta.service';
import type { DominioCurado, DominioDisponible, DominioItem, EventoToggle, ResumenConfirmacion } from '../models';
import { WordCloudComponent } from '../word-cloud/word-cloud.component';
import { DominioListComponent } from '../dominio-list/dominio-list.component';

// Sección 3 — Validación de disponibilidad contra Cloudflare (tal como el POC):
// vista dual (nube + checkboxes) sobre los dominios completos (base × TLD),
// selección de hasta 10, verificar, resultados solo disponibles con selección
// única, advertencia definitiva antes de confirmar -> solicitado -> provisionar 501.

export interface ResultadoFinal {
  resumen: ResumenConfirmacion;
  provisionarMensaje: string;
}

const ESTADO_CARGANDO = new Set(['loading', 'reloading']);

@Component({
  selector: 'app-seccion3-validar',
  standalone: true,
  imports: [WordCloudComponent, DominioListComponent],
  templateUrl: './seccion3-validar.component.html',
  styleUrls: ['./seccion3-validar.component.css'],
})
export class Seccion3ValidarComponent {
  readonly propuestaId = input<string | null>(null);
  readonly candidatos = input<DominioCurado[]>([]);

  readonly regresar = output<void>();
  readonly finalizado = output<ResultadoFinal>();

  private readonly service = inject(PropuestaService);

  readonly maxSeleccion = environment.maxElegidos;

  // Vista previa a verificar: dominios completos (base × tld) con el peso de la base.
  readonly dominiosCandidatos = computed<DominioItem[]>(() =>
    this.candidatos().flatMap((c) =>
      c.tlds.map((tld) => ({ dominio: `${c.base}${tld}`, peso: c.peso, seleccionado: false })),
    ),
  );

  // --- Fase de la Sección 3 ---
  readonly fase = signal<'select' | 'verifying' | 'results' | 'confirming' | 'error'>('select');
  readonly seleccionados = signal<string[]>([]);
  readonly resultados = signal<DominioDisponible[]>([]);
  readonly elegido = signal<string | null>(null);
  readonly mostrarAdvertencia = signal(false);
  readonly errorMensaje = signal<string | null>(null);
  // Resumen de confirmación capturado en una señal propia: el recurso de
  // confirmar pierde su valor al anular la petición, y provisionar lo necesita
  // cuando termina (501) para emitir el resultado final.
  private readonly resumenConfirmado = signal<ResumenConfirmacion | null>(null);

  // Peticiones.
  readonly peticionVerificar = signal<PeticionVerificar | null>(null);
  readonly recursoVerificar = this.service.verificar(this.peticionVerificar);

  readonly peticionConfirmar = signal<PeticionConfirmar | null>(null);
  readonly recursoConfirmar = this.service.confirmar(this.peticionConfirmar);

  readonly peticionProvisionar = signal<{ dominio: string } | null>(null);
  readonly recursoProvisionar = this.service.provisionar(this.peticionProvisionar);

  readonly verificando = computed(() => ESTADO_CARGANDO.has(this.recursoVerificar.status()));
  readonly confirmando = computed(() => ESTADO_CARGANDO.has(this.recursoConfirmar.status()));

  // Vista de selección (pre-verificación), ligada nube + lista.
  readonly itemsSeleccion = computed<DominioItem[]>(() => {
    const sel = new Set(this.seleccionados());
    return this.dominiosCandidatos().map((d) => ({ ...d, seleccionado: sel.has(d.dominio) }));
  });

  // Vista de resultados (solo disponibles), selección única.
  readonly itemsResultados = computed<DominioItem[]>(() =>
    this.resultados().map((r) => ({
      dominio: r.dominio,
      peso: r.pesoNormalizado,
      seleccionado: r.dominio === this.elegido(),
      tier: r.tier,
    })),
  );

  readonly hayDisponibles = computed(() => this.resultados().length > 0);
  readonly puedeVerificar = computed(
    () => this.seleccionados().length >= 1 && this.seleccionados().length <= this.maxSeleccion && !this.verificando(),
  );
  readonly puedeConfirmar = computed(
    () => this.elegido() !== null && !this.confirmando() && !this.verificando(),
  );

  constructor() {
    // Reinicia la Sección 3 cuando llegan candidatos NUEVOS desde la Sección 2
    // (un nuevo "Guardar y continuar"). Descarta resultados de verificación
    // previos que el visitante abandonó al volver a la Sección 2 a mejorar
    // las palabras: se vuelve a la fase de selección con la lista nueva.
    effect(() => {
      this.candidatos();
      this.fase.set('select');
      this.seleccionados.set([]);
      this.resultados.set([]);
      this.elegido.set(null);
      this.errorMensaje.set(null);
      this.mostrarAdvertencia.set(false);
      this.resumenConfirmado.set(null);
    });

    effect(() => {
      const estado = this.recursoVerificar.status();
      if (estado === 'resolved') {
        const valor = this.recursoVerificar.value();
        if (valor) {
          this.resultados.set(valor.dominios);
          this.elegido.set(null);
          this.fase.set('results');
        }
        this.peticionVerificar.set(null);
      } else if (estado === 'error') {
        this.errorMensaje.set(this.mensajeError(this.recursoVerificar.error(), 'No se pudo verificar la disponibilidad'));
        this.fase.set('error');
        this.peticionVerificar.set(null);
      }
    });

    effect(() => {
      const estado = this.recursoConfirmar.status();
      if (estado === 'resolved') {
        const valor = this.recursoConfirmar.value();
        if (valor) {
          const id = this.propuestaId();
          const dominio = this.elegido();
          this.resumenConfirmado.set(valor);
          this.fase.set('confirming');
          this.peticionConfirmar.set(null);
          if (id && dominio) this.peticionProvisionar.set({ dominio });
        }
      } else if (estado === 'error') {
        this.errorMensaje.set(this.mensajeError(this.recursoConfirmar.error(), 'No se pudo confirmar el dominio'));
        this.fase.set('error');
        this.peticionConfirmar.set(null);
      }
    });

    effect(() => {
      const estado = this.recursoProvisionar.status();
      if (estado === 'error' || estado === 'resolved') {
        const resumen = this.resumenConfirmado();
        if (resumen) {
          const mensaje = this.mensajeProvisionar(this.recursoProvisionar.error());
          this.finalizado.emit({ resumen, provisionarMensaje: mensaje });
        }
        this.peticionProvisionar.set(null);
      }
    });
  }

  // --- Acciones ---

  toggleSeleccion(ev: EventoToggle): void {
    this.seleccionados.update((actuales) =>
      ev.seleccionado
        ? [...actuales, ev.dominio]
        : actuales.filter((d) => d !== ev.dominio),
    );
  }

  toggleElegido(ev: EventoToggle): void {
    this.elegido.set(ev.seleccionado ? ev.dominio : null);
  }

  onVerificar(): void {
    const id = this.propuestaId();
    if (!id || !this.puedeVerificar()) return;
    this.errorMensaje.set(null);
    this.fase.set('verifying');
    this.peticionVerificar.set({ id, dominios: this.seleccionados() });
  }

  // Advertencia definitiva (modal) antes de confirmar.
  solicitarConfirmacion(): void {
    if (!this.puedeConfirmar()) return;
    this.mostrarAdvertencia.set(true);
  }

  onAdvertenciaAceptar(): void {
    const id = this.propuestaId();
    const dominio = this.elegido();
    this.mostrarAdvertencia.set(false);
    if (!id || !dominio) return;
    this.errorMensaje.set(null);
    this.peticionConfirmar.set({ id, dominio });
  }

  onAdvertenciaCancelar(): void {
    this.mostrarAdvertencia.set(false);
  }

  // Vuelve a la Sección 2 (conserva la selección de candidatos).
  volverASeccion2(): void {
    this.regresar.emit();
  }

  // --- Utilidades ---

  private mensajeError(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const cuerpo = err.error as { error?: string } | undefined;
      if (cuerpo && typeof cuerpo.error === 'string' && cuerpo.error) return cuerpo.error;
    }
    return fallback;
  }

  private mensajeProvisionar(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      const cuerpo = err.error as { mensaje?: string } | undefined;
      if (cuerpo && typeof cuerpo.mensaje === 'string' && cuerpo.mensaje) return cuerpo.mensaje;
      if (err.status === 501) return 'Not Implemented (501)';
      return `Error inesperado del aprovisionamiento (${err.status})`;
    }
    return 'El aprovisionamiento no está implementado en esta versión (501).';
  }
}
