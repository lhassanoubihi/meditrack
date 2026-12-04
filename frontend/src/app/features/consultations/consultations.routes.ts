import { Routes } from '@angular/router';

import { roleGuard } from '../../core/guards/role.guard';

export const CONSULTATION_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./consultation-list/consultation-list.component').then(
        (m) => m.ConsultationListComponent
      )
  },
  {
    path: 'new',
    canActivate: [roleGuard],
    data: { roles: ['medecin', 'admin'] },
    loadComponent: () =>
      import('./consultation-form/consultation-form.component').then(
        (m) => m.ConsultationFormComponent
      )
  },
  {
    path: ':id/edit',
    canActivate: [roleGuard],
    data: { roles: ['medecin', 'admin'] },
    loadComponent: () =>
      import('./consultation-form/consultation-form.component').then(
        (m) => m.ConsultationFormComponent
      )
  }
];
