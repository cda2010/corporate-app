import {
  CatalogPlugin,
  type CorpPluginCapability,
  type CorpPluginRoute,
  type CorpPluginServiceEntry
} from '../../core/plugin';

/** Utilisateurs, arborescence et règles — `/app/admin/*`. */
export class AdminPlugin extends CatalogPlugin {
  readonly id = 'admin';
  readonly name = 'Administration';

  override routes(): CorpPluginRoute[] {
    return [
      {
        path: 'admin/users',
        loadComponent: () => import('../../feature/admin/users.page').then((m) => m.UsersAdminPage)
      },
      {
        path: 'admin/org',
        loadComponent: () => import('../../feature/admin/org-tree.page').then((m) => m.OrgTreePage)
      },
      {
        path: 'admin/approval-rules',
        loadComponent: () =>
          import('../../feature/admin/approval-rules.page').then((m) => m.ApprovalRulesPage)
      }
    ];
  }

  override services(): CorpPluginServiceEntry[] {
    return [
      {
        id: 'users',
        label: 'Utilisateurs',
        sub: 'Rôles et scopes (DIRECT / SUBTREE)',
        icon: 'pi pi-user-edit',
        route: '/app/admin/users',
        group: 'Admin',
        nav: true,
        order: 60
      },
      {
        id: 'org-tree',
        label: 'Arborescence',
        sub: 'Holding, filiales et comptes',
        icon: 'pi pi-sitemap',
        route: '/app/admin/org',
        group: 'Admin',
        nav: true,
        showOnHome: true,
        featured: true,
        order: 61
      },
      {
        id: 'approval-rules',
        label: 'Règles d’approbation',
        sub: 'Seuils et niveaux par entité',
        icon: 'pi pi-shield',
        route: '/app/admin/approval-rules',
        group: 'Admin',
        nav: true,
        showOnHome: true,
        featured: true,
        order: 62
      }
    ];
  }

  override capabilities(): CorpPluginCapability[] {
    return [
      {
        id: 'ADMIN_USERS',
        label: 'Utilisateurs',
        route: '/app/admin/users',
        icon: 'pi pi-user-edit'
      },
      {
        id: 'ADMIN_ORG',
        label: 'Arborescence',
        route: '/app/admin/org',
        icon: 'pi pi-sitemap'
      },
      {
        id: 'APPROVAL_RULES',
        label: 'Règles d’approbation',
        route: '/app/admin/approval-rules',
        icon: 'pi pi-shield'
      }
    ];
  }
}
