import { Routes } from '@angular/router';

export const PHARMACY_ROUTES: Routes = [
  {
    path: '',
    redirectTo: 'stock',
    pathMatch: 'full'
  },
  {
    path: 'stock',
    loadComponent: () =>
      import('./stock-management/stock-management.component').then(
        (m) => m.StockManagementComponent
      )
  }
];
