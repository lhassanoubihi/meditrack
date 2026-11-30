import { Routes } from '@angular/router';

import { roleGuard } from '../../core/guards/role.guard';

export const RENDEZVOUS_ROUTES: Routes = [
  {
    path: '',
    redirectTo: 'new',
    pathMatch: 'full'
  },
  {
    path: 'new',
    loadComponent: () =>
      import('./booking/rdv-booking.component').then((m) => m.RdvBookingComponent)
  },
  {
    path: 'disponibilites',
    canActivate: [roleGuard],
    data: { roles: ['medecin', 'admin'] },
    loadComponent: () =>
      import('./disponibilites/disponibilites.component').then(
        (m) => m.DisponibilitesComponent
      )
  }
];
