import { ApplicationConfig, provideZonelessChangeDetection } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { routes } from './app.routes';

// Configuración raíz de la app (ZONELESS, Angular v22):
// - provideZonelessChangeDetection(): detección de cambios sin zone.js.
//   La app es signals-first (httpResource, computed, effect) y los eventos del DOM
//   notifican de forma automática, por lo que zone.js es prescindible.
// - provideHttpClient(withFetch()): usa el fetch nativo del navegador.
// - withComponentInputBinding(): permite leer el parámetro :token de la ruta
//   como un input() con signals en el componente.
export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withFetch()),
  ],
};
