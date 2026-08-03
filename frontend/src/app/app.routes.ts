import { Routes } from '@angular/router';
import { PropuestaComponent } from './propuesta/propuesta.component';

// Ruta pública del POC: /propuesta/:token (token fijo, ej. poc-demo-001).
export const routes: Routes = [
  { path: '', redirectTo: '/propuesta/poc-demo-001', pathMatch: 'full' },
  { path: 'propuesta/:token', component: PropuestaComponent },
  { path: '**', redirectTo: '/propuesta/poc-demo-001' },
];
