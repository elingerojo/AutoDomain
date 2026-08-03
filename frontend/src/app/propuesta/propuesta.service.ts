import { Injectable, type Signal } from '@angular/core';
import { httpResource, type HttpResourceRef, type HttpResourceRequest } from '@angular/common/http';
import { environment } from '../../environments/environment';
import type {
  ActualizarRequest,
  CalificarRequest,
  CandidatoBase,
  ConfirmarRequest,
  CrearRequest,
  EnriquecerRequest,
  GuardarCandidatosRequest,
  ProvisionarRequest,
  ResumenConfirmacion,
  RespuestaActualizar,
  RespuestaCalificar,
  RespuestaCrear,
  RespuestaEnriquecer,
  RespuestaGuardarCandidatos,
  RespuestaRehidratar,
  RespuestaVerificar,
  VerificarRequest,
} from './models';

// Servicio de propuesta basado en httpResource (Signals) + fetch nativo del
// navegador (provideHttpClient(withFetch())). Cada método recibe una señal con
// la petición; al definirla se dispara la llamada HTTP de forma reactiva.
// No se importa rxjs en el código de la app.

// Peticiones que incluyen un id de propuesta en la ruta.
export interface PeticionConId {
  id: string;
}

export type PeticionActualizar = PeticionConId & ActualizarRequest;
export type PeticionEnriquecer = PeticionConId & EnriquecerRequest;
export type PeticionCalificar = PeticionConId & CalificarRequest;
export type PeticionGuardar = PeticionConId & GuardarCandidatosRequest;
export type PeticionVerificar = PeticionConId & VerificarRequest;
export type PeticionConfirmar = PeticionConId & ConfirmarRequest;

@Injectable({ providedIn: 'root' })
export class PropuestaService {
  private readonly base = environment.apiUrl;
  private readonly token = environment.pocToken;

  crear(peticion: Signal<CrearRequest | null>): HttpResourceRef<RespuestaCrear | undefined> {
    return httpResource<RespuestaCrear>(() => {
      const p = peticion();
      return p
        ? this.peticionPost('/api/propuestas', { idea: p.idea, ciudad: p.ciudad, categoria: p.categoria, palabras: p.palabras })
        : undefined;
    });
  }

  actualizar(peticion: Signal<PeticionActualizar | null>): HttpResourceRef<RespuestaActualizar | undefined> {
    return httpResource<RespuestaActualizar>(() => {
      const p = peticion();
      return p
        ? this.peticionPatch(`/api/propuestas/${p.id}`, {
            idea: p.idea,
            ciudad: p.ciudad,
            categoria: p.categoria,
            palabras: p.palabras,
          })
        : undefined;
    });
  }

  rehidratar(peticion: Signal<string | null>): HttpResourceRef<RespuestaRehidratar | undefined> {
    return httpResource<RespuestaRehidratar>(() => {
      const id = peticion();
      return id ? this.peticionGet(`/api/propuestas/${id}`) : undefined;
    });
  }

  enriquecer(peticion: Signal<PeticionEnriquecer | null>): HttpResourceRef<RespuestaEnriquecer | undefined> {
    return httpResource<RespuestaEnriquecer>(() => {
      const p = peticion();
      return p ? this.peticionPost(`/api/propuestas/${p.id}/enriquecer`, { base: p.base }) : undefined;
    });
  }

  calificar(peticion: Signal<PeticionCalificar | null>): HttpResourceRef<RespuestaCalificar | undefined> {
    return httpResource<RespuestaCalificar>(() => {
      const p = peticion();
      return p
        ? this.peticionPost(`/api/propuestas/${p.id}/calificar`, { base: p.base as CandidatoBase[] })
        : undefined;
    });
  }

  guardarCandidatos(peticion: Signal<PeticionGuardar | null>): HttpResourceRef<RespuestaGuardarCandidatos | undefined> {
    return httpResource<RespuestaGuardarCandidatos>(() => {
      const p = peticion();
      return p ? this.peticionPost(`/api/propuestas/${p.id}/candidatos`, { candidatos: p.candidatos }) : undefined;
    });
  }

  verificar(peticion: Signal<PeticionVerificar | null>): HttpResourceRef<RespuestaVerificar | undefined> {
    return httpResource<RespuestaVerificar>(() => {
      const p = peticion();
      return p ? this.peticionPost(`/api/propuestas/${p.id}/verificar`, { dominios: p.dominios }) : undefined;
    });
  }

  confirmar(peticion: Signal<PeticionConfirmar | null>): HttpResourceRef<ResumenConfirmacion | undefined> {
    return httpResource<ResumenConfirmacion>(() => {
      const p = peticion();
      return p ? this.peticionPost(`/api/propuestas/${p.id}/confirmar`, { dominio: p.dominio }) : undefined;
    });
  }

  provisionar(peticion: Signal<ProvisionarRequest | null>): HttpResourceRef<unknown> {
    return httpResource<unknown>(() => {
      const p = peticion();
      return p ? this.peticionPost('/api/provisionar', { dominio: p.dominio }) : undefined;
    });
  }

  private peticionGet(ruta: string): HttpResourceRequest {
    return { url: `${this.base}${ruta}`, method: 'GET', params: { token: this.token } };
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

  private peticionPatch(ruta: string, body: unknown): HttpResourceRequest {
    return {
      url: `${this.base}${ruta}`,
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      params: { token: this.token },
      body,
    };
  }
}
