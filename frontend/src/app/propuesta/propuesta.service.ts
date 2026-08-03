import { Injectable, type Signal } from '@angular/core';
import { httpResource, type HttpResourceRef, type HttpResourceRequest } from '@angular/common/http';
import { environment } from '../../environments/environment';
import type {
  GenerarRequest,
  VerificarRequest,
  ConfirmarRequest,
  ProvisionarRequest,
  RespuestaGenerar,
  RespuestaVerificar,
  ResumenConfirmacion,
} from './models';

// Servicio de propuesta basado en httpResource (Signals) + fetch nativo del
// navegador (provideHttpClient(withFetch())). Cada método recibe una señal con
// la petición (tipos de backend/src/shared/models.ts); al definirla se dispara
// la llamada HTTP de forma reactiva. No se importa rxjs en el código de la app.
@Injectable({ providedIn: 'root' })
export class PropuestaService {
  private readonly base = environment.apiUrl;
  private readonly token = environment.pocToken;

  generar(peticion: Signal<GenerarRequest | null>): HttpResourceRef<RespuestaGenerar | undefined> {
    return httpResource<RespuestaGenerar>(() => {
      const p = peticion();
      return p ? this.peticionPost('/api/propuesta/generar', { idea: p.idea, ciudad: p.ciudad }) : undefined;
    });
  }

  verificar(peticion: Signal<VerificarRequest | null>): HttpResourceRef<RespuestaVerificar | undefined> {
    return httpResource<RespuestaVerificar>(() => {
      const p = peticion();
      return p
        ? this.peticionPost('/api/propuesta/verificar', { propuestaId: p.propuestaId, dominios: p.dominios })
        : undefined;
    });
  }

  confirmar(peticion: Signal<ConfirmarRequest | null>): HttpResourceRef<ResumenConfirmacion | undefined> {
    return httpResource<ResumenConfirmacion>(() => {
      const p = peticion();
      return p
        ? this.peticionPost('/api/propuesta/confirmar', { propuestaId: p.propuestaId, dominio: p.dominio })
        : undefined;
    });
  }

  provisionar(peticion: Signal<ProvisionarRequest | null>): HttpResourceRef<unknown> {
    return httpResource<unknown>(() => {
      const p = peticion();
      return p
        ? this.peticionPost('/api/provisionar', { propuestaId: p.propuestaId, dominio: p.dominio })
        : undefined;
    });
  }

  private peticionPost(ruta: string, body: unknown): HttpResourceRequest {
    return {
      url: `${this.base}${ruta}`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      params: { token: this.token },
      body,
    };
  }
}
