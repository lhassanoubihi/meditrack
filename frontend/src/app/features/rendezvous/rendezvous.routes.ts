import { Routes } from '@angular/router';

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
  }
];
