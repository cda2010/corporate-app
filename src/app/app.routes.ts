import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';

/**
 * Routes shell uniquement (connexion, accueil, services, historique).
 * Les écrans métier sont montés au bootstrap via PluginManager + mergePluginRoutes.
 */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'app/dashboard' },
  {
    path: 'login',
    loadComponent: () => import('./feature/login/login.page').then((m) => m.LoginPage)
  },
  {
    path: 'app',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell.component').then((m) => m.ShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./feature/dashboard/dashboard.page').then((m) => m.DashboardPage)
      },
      {
        path: 'services',
        loadComponent: () =>
          import('./feature/services/services.page').then((m) => m.ServicesPage)
      },
      {
        path: 'history',
        loadComponent: () => import('./feature/history/history.page').then((m) => m.HistoryPage)
      }
    ]
  },
  { path: '**', redirectTo: 'app/dashboard' }
];
