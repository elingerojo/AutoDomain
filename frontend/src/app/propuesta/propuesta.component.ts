import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { PropuestaService, type PeticionActualizar } from './propuesta.service';
import type {
  CrearRequest,
  DominioCurado,
  DominioGuardado,
  ResumenConfirmacion,
  RespuestaRehidratar,
} from './models';
import { Seccion1DefinirComponent, type DatosSeccion1, type PropuestaInicial } from './seccion1-definir/seccion1-definir.component';
import { Seccion2GenerarComponent } from './seccion2-generar/seccion2-generar.component';
import { Seccion3ValidarComponent, type ResultadoFinal } from './seccion3-validar/seccion3-validar.component';

// Shell del asistente de 3 secciones + pantalla final. Maneja la persistencia
// de la Sección 1 (crear/actualizar), la rehidratación de la sesión y la
// navegación entre secciones (conservando el estado de cada una).

export type Seccion = 1 | 2 | 3 | 4;

const ESTADO_CARGANDO = new Set(['loading', 'reloading']);

@Component({
  selector: 'app-propuesta',
  standalone: true,
  imports: [Seccion1DefinirComponent, Seccion2GenerarComponent, Seccion3ValidarComponent],
  templateUrl: './propuesta.component.html',
  styleUrls: ['./propuesta.component.css'],
})
export class PropuestaComponent {
  // Parámetro de ruta :token (leído con withComponentInputBinding).
  readonly token = input.required<string>();

  private readonly service = inject(PropuestaService);

  // --- Navegación y estado compartido ---
  readonly seccion = signal<Seccion>(1);
  readonly propuestaId = signal<string | null>(null);
  readonly propuestaInicial = signal<PropuestaInicial | null>(null);
  readonly palabrasSeleccionadas = signal<string[]>([]);
  // Candidatos curados que pasan de la Sección 2 a la 3.
  readonly candidatosCurados = signal<DominioCurado[]>([]);
  // Filas crudas guardadas (para restaurar la Sección 2 al rehidratar).
  readonly candidatosInicialesSeccion2 = signal<DominioGuardado[]>([]);
  // Versión de la Sección 1 (se incrementa al re-enviar para regenerar la Sección 2).
  readonly versionSeccion2 = signal(0);

  // --- Pantalla final ---
  readonly resumen = signal<ResumenConfirmacion | null>(null);
  readonly provisionarMensaje = signal<string | null>(null);
  readonly errorMensaje = signal<string | null>(null);

  // --- Peticiones (crear / actualizar / rehidratar) ---
  readonly peticionCrear = signal<CrearRequest | null>(null);
  readonly recursoCrear = this.service.crear(this.peticionCrear);

  readonly peticionActualizar = signal<PeticionActualizar | null>(null);
  readonly recursoActualizar = this.service.actualizar(this.peticionActualizar);

  readonly peticionRehidratar = signal<string | null>(null);
  readonly recursoRehidratar = this.service.rehidratar(this.peticionRehidratar);

  readonly persistiendo = computed(
    () => ESTADO_CARGANDO.has(this.recursoCrear.status()) || ESTADO_CARGANDO.has(this.recursoActualizar.status()),
  );

  readonly tokenValido = computed(() => this.token() === environment.pocToken);

  private readonly claveLocalStorage = () => `autoDomains.propuesta.${this.token()}`;

  constructor() {
    // Avance al terminar la Sección 1 (crear o actualizar).
    effect(() => {
      if (this.recursoCrear.status() === 'resolved') {
        const valor = this.recursoCrear.value();
        if (valor) {
          this.propuestaId.set(valor.propuestaId);
          localStorage.setItem(this.claveLocalStorage(), valor.propuestaId);
          this.errorMensaje.set(null);
          this.seccion.set(2);
        }
        this.peticionCrear.set(null);
      } else if (this.recursoCrear.status() === 'error') {
        this.errorMensaje.set(this.mensajeError(this.recursoCrear.error(), 'No se pudo crear la propuesta'));
        this.peticionCrear.set(null);
      }
    });

    effect(() => {
      if (this.recursoActualizar.status() === 'resolved') {
        this.errorMensaje.set(null);
        this.seccion.set(2);
        this.peticionActualizar.set(null);
      } else if (this.recursoActualizar.status() === 'error') {
        this.errorMensaje.set(this.mensajeError(this.recursoActualizar.error(), 'No se pudo actualizar la propuesta'));
        this.peticionActualizar.set(null);
      }
    });

    // Rehidratación: retoma la sesión guardada (persistencia Híbrida).
    effect(() => {
      const estado = this.recursoRehidratar.status();
      if (estado === 'resolved') {
        const valor = this.recursoRehidratar.value();
        if (valor) {
          this.aplicarRehidratacion(valor);
        }
        this.peticionRehidratar.set(null);
      } else if (estado === 'error') {
        // La propuesta guardada ya no existe: se limpia y se empieza de cero.
        localStorage.removeItem(this.claveLocalStorage());
        this.errorMensaje.set(null);
        this.peticionRehidratar.set(null);
      }
    });

    // Intento de retomar la sesión al cargar. El token de ruta (input.required)
    // no está disponible durante el constructor (NG0950), por lo que la lectura
    // del localStorage se hace dentro de un effect que corre cuando el input ya
    // fue asignado por Angular.
    effect(() => {
      const token = this.token();
      if (!token) return;
      const guardado = localStorage.getItem(this.claveLocalStorage());
      if (guardado) this.peticionRehidratar.set(guardado);
    });
  }

  // --- Acciones ---

  onSeccion1Continuar(datos: DatosSeccion1): void {
    const propuestaInicial: PropuestaInicial = {
      idea: datos.idea,
      ciudad: datos.ciudad,
      categoria: datos.categoria,
      palabras: datos.palabras,
    };
    this.propuestaInicial.set(propuestaInicial);
    this.palabrasSeleccionadas.set(datos.palabras);
    this.versionSeccion2.update((v) => v + 1);
    this.errorMensaje.set(null);

    const id = this.propuestaId();
    if (id) {
      this.peticionActualizar.set({ id, ...datos });
    } else {
      this.peticionCrear.set(datos);
    }
  }

  onSeccion2Regresar(): void {
    this.seccion.set(1);
  }

  onSeccion2Guardado(curados: DominioCurado[]): void {
    this.candidatosCurados.set(curados);
    this.seccion.set(3);
  }

  onSeccion3Regresar(): void {
    this.seccion.set(2);
  }

  onSeccion3Finalizado(resultado: ResultadoFinal): void {
    this.resumen.set(resultado.resumen);
    this.provisionarMensaje.set(resultado.provisionarMensaje);
    this.seccion.set(4);
  }

  reiniciar(): void {
    localStorage.removeItem(this.claveLocalStorage());
    this.seccion.set(1);
    this.propuestaId.set(null);
    this.propuestaInicial.set(null);
    this.palabrasSeleccionadas.set([]);
    this.candidatosCurados.set([]);
    this.candidatosInicialesSeccion2.set([]);
    this.versionSeccion2.set(0);
    this.resumen.set(null);
    this.provisionarMensaje.set(null);
    this.errorMensaje.set(null);
  }

  // Navegación del stepper: solo permite ir hacia atrás.
  irA(paso: number): void {
    if (paso < this.seccion()) this.seccion.set(paso as Seccion);
  }

  nombrePaso(n: number): string {
    return n === 1 ? 'Definir' : n === 2 ? 'Generar' : 'Validar';
  }

  // --- Utilidades ---

  private aplicarRehidratacion(valor: RespuestaRehidratar): void {
    const { propuesta, dominios } = valor;
    this.propuestaId.set(propuesta.id);
    this.propuestaInicial.set({
      idea: propuesta.idea,
      ciudad: propuesta.ciudad,
      categoria: propuesta.categoria,
      palabras: propuesta.palabras,
    });
    this.palabrasSeleccionadas.set(propuesta.palabras);
    // Filas crudas para restaurar la Sección 2 y agrupadas para la Sección 3.
    this.candidatosInicialesSeccion2.set(dominios);
    this.candidatosCurados.set(this.agruparGuardados(dominios));
    // Si hay candidatos guardados, se retoma la Sección 2; si no, la Sección 1.
    this.seccion.set(dominios.length > 0 ? 2 : 1);
  }

  private agruparGuardados(guardados: DominioGuardado[]): DominioCurado[] {
    const mapa = new Map<string, DominioCurado>();
    for (const g of guardados) {
      if (g.estado !== 'candidato') continue;
      const previo = mapa.get(g.base);
      if (previo) {
        if (!previo.tlds.includes(g.tld)) previo.tlds.push(g.tld);
      } else {
        mapa.set(g.base, { base: g.base, tlds: [g.tld], peso: g.peso });
      }
    }
    return [...mapa.values()].sort((a, b) => b.peso - a.peso);
  }

  private mensajeError(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const cuerpo = err.error as { error?: string } | undefined;
      if (cuerpo && typeof cuerpo.error === 'string' && cuerpo.error) return cuerpo.error;
    }
    return fallback;
  }
}
