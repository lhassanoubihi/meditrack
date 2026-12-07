import { Routes } from '@angular/router';

import { roleGuard } from '../../core/guards/role.guard';

export const ORDONNANCE_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./ordonnance-list/ordonnance-list.component').then(
        (m) => m.OrdonnanceListComponent
      )
  },
  {
    path: 'new',
    canActivate: [roleGuard],
    data: { roles: ['medecin', 'admin'] },
    loadComponent: () =>
      import('./ordonnance-form/ordonnance-form.component').then(
        (m) => m.OrdonnanceFormComponent
      )
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./ordonnance-detail/ordonnance-detail.component').then(
        (m) => m.OrdonnanceDetailComponent
      )
  }
];
