import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { PropuestaService } from './propuesta.service';
import {
  type ConfirmarRequest,
  type DominioItem,
  type EventoToggle,
  type GenerarRequest,
  type ProvisionarRequest,
  type ResumenConfirmacion,
  type VerificarRequest,
} from './models';
import { WordCloudComponent } from './word-cloud/word-cloud.component';
import { DominioListComponent } from './dominio-list/dominio-list.component';

export type Fase =
  | 'form'
  | 'generating'
  | 'select'
  | 'verifying'
  | 'results'
  | 'confirming'
  | 'success'
  | 'error';

// Estados de recurso (httpResource): 'idle' | 'loading' | 'reloading' | 'resolved' | 'error' | 'local'.
const ESTADO_RESUELTO = 'resolved' as const;
const ESTADO_ERROR = 'error' as const;

@Component({
  selector: 'app-propuesta',
  standalone: true,
  imports: [FormsModule, WordCloudComponent, DominioListComponent],
  templateUrl: './propuesta.component.html',
  styleUrls: ['./propuesta.component.css'],
})
export class PropuestaComponent {
  // Parámetro de ruta :token (leído con withComponentInputBinding).
  readonly token = input.required<string>();

  private readonly service = inject(PropuestaService);

  // --- Formulario ---
  readonly idea = signal('');
  readonly ciudad = signal('');

  // --- Peticiones (httpResource + fetch nativo) ---
  readonly peticionGenerar = signal<GenerarRequest | null>(null);
  readonly recursoGenerar = this.service.generar(this.peticionGenerar);

  readonly peticionVerificar = signal<VerificarRequest | null>(null);
  readonly recursoVerificar = this.service.verificar(this.peticionVerificar);

  readonly peticionConfirmar = signal<ConfirmarRequest | null>(null);
  readonly recursoConfirmar = this.service.confirmar(this.peticionConfirmar);

  readonly peticionProvisionar = signal<ProvisionarRequest | null>(null);
  readonly recursoProvisionar = this.service.provisionar(this.peticionProvisionar);

  // --- Estado de la UI ---
  readonly fase = signal<Fase>('form');
  // Recuerda en qué vista dual quedarse al reintentar tras un error.
  readonly modo = signal<'select' | 'results'>('select');
  readonly candidatos = signal<DominioItem[]>([]);
  readonly propuestaId = signal<string | null>(null);
  readonly resumen = signal<ResumenConfirmacion | null>(null);
  readonly provisionarMensaje = signal<string | null>(null);
  readonly errorMensaje = signal<string | null>(null);

  readonly MAX_SELECCION = 10;

  readonly tokenValido = computed(() => this.token() === environment.pocToken);
  readonly seleccionados = computed(() => this.candidatos().filter((c) => c.seleccionado).length);
  readonly haySeleccion = computed(() => this.seleccionados() > 0);
  readonly dominiosSeleccionados = computed(() =>
    this.candidatos().filter((c) => c.seleccionado).map((c) => c.dominio),
  );

  constructor() {
    // Avance de fases: al resolverse/fallar cada recurso se actualiza el estado.
    effect(() => {
      const estado = this.recursoGenerar.status();
      if (estado === ESTADO_RESUELTO) {
        const valor = this.recursoGenerar.value();
        if (valor) {
          this.propuestaId.set(valor.propuestaId);
          this.candidatos.set(
            valor.candidatos.map((c) => ({ dominio: c.dominio, peso: c.peso, seleccionado: false })),
          );
          this.modo.set('select');
          this.fase.set('select');
        }
      } else if (estado === ESTADO_ERROR) {
        this.errorMensaje.set(this.mensajeError(this.recursoGenerar.error(), 'No se pudo generar la propuesta'));
        this.fase.set('error');
      }
    });

    effect(() => {
      const estado = this.recursoVerificar.status();
      if (estado === ESTADO_RESUELTO) {
        const valor = this.recursoVerificar.value();
        if (valor) {
          // Resultados en vista dual: solo disponibles, con peso normalizado.
          this.candidatos.set(
            valor.dominios.map((d) => ({
              dominio: d.dominio,
              peso: d.pesoNormalizado,
              seleccionado: false,
              tier: d.tier,
            })),
          );
          this.modo.set('results');
          this.fase.set('results');
        }
      } else if (estado === ESTADO_ERROR) {
        this.errorMensaje.set(
          this.mensajeError(this.recursoVerificar.error(), 'No se pudo verificar la disponibilidad'),
        );
        this.fase.set('error');
      }
    });

    effect(() => {
      const estado = this.recursoConfirmar.status();
      if (estado === ESTADO_RESUELTO) {
        const valor = this.recursoConfirmar.value();
        if (valor) {
          this.resumen.set(valor);
          // Tras confirmar (estado "solicitado"), se llama al aprovisionamiento (501).
          const id = this.propuestaId();
          if (id) this.peticionProvisionar.set({ propuestaId: id, dominio: valor.dominio });
        }
      } else if (estado === ESTADO_ERROR) {
        this.errorMensaje.set(this.mensajeError(this.recursoConfirmar.error(), 'No se pudo confirmar el dominio'));
        this.fase.set('error');
      }
    });

    effect(() => {
      const estado = this.recursoProvisionar.status();
      if (estado === ESTADO_ERROR) {
        // El 501 es el fin esperado del POC (sin pago).
        this.provisionarMensaje.set(this.mensajeProvisionar(this.recursoProvisionar.error()));
        this.fase.set('success');
      } else if (estado === ESTADO_RESUELTO) {
        this.provisionarMensaje.set('El aprovisionamiento respondió de forma inesperada.');
        this.fase.set('success');
      }
    });
  }

  // --- Acciones del visitante ---

  generar(): void {
    const idea = this.idea().trim();
    const ciudad = this.ciudad().trim();
    if (idea.length < 3) {
      this.errorMensaje.set('Escribe una idea de negocio (mínimo 3 caracteres).');
      this.fase.set('error');
      return;
    }
    if (ciudad.length < 2) {
      this.errorMensaje.set('Escribe una ciudad (mínimo 2 caracteres).');
      this.fase.set('error');
      return;
    }
    this.errorMensaje.set(null);
    this.fase.set('generating');
    this.peticionGenerar.set({ idea, ciudad });
  }

  toggle(ev: EventoToggle): void {
    this.candidatos.update((lista) =>
      lista.map((c) => (c.dominio === ev.dominio ? { ...c, seleccionado: ev.seleccionado } : c)),
    );
  }

  verificar(): void {
    const id = this.propuestaId();
    const dominios = this.dominiosSeleccionados();
    if (!id || dominios.length === 0) return;
    this.errorMensaje.set(null);
    this.fase.set('verifying');
    // Solo viajan los seleccionados (máx 10, impuesto por el backend).
    this.peticionVerificar.set({ propuestaId: id, dominios });
  }

  confirmar(): void {
    const id = this.propuestaId();
    const seleccion = this.dominiosSeleccionados();
    if (!id || seleccion.length !== 1) return;
    this.errorMensaje.set(null);
    this.fase.set('confirming');
    this.peticionConfirmar.set({ propuestaId: id, dominio: seleccion[0] });
  }

  // Vuelve al formulario sin consultar Cloudflare (nuevo ciclo genera otra propuesta).
  volverAEditar(): void {
    this.peticionGenerar.set(null);
    this.peticionVerificar.set(null);
    this.peticionConfirmar.set(null);
    this.peticionProvisionar.set(null);
    this.candidatos.set([]);
    this.propuestaId.set(null);
    this.resumen.set(null);
    this.provisionarMensaje.set(null);
    this.errorMensaje.set(null);
    this.fase.set('form');
  }

  reintentar(): void {
    this.errorMensaje.set(null);
    this.fase.set(this.modo());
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
