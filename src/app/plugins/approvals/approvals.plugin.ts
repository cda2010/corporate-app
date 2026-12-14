import {
  CatalogPlugin,
  type CorpPluginCapability,
  type CorpPluginRoute,
  type CorpPluginServiceEntry
} from '../../core/plugin';

/** File maker / checker — `/app/approvals`. */
export class ApprovalsPlugin extends CatalogPlugin {
  readonly id = 'approvals';
  readonly name = 'Approbations';

  override routes(): CorpPluginRoute[] {
    return [
      {
        path: 'approvals',
        loadComponent: () =>
          import('../../feature/approvals/approvals.page').then((m) => m.ApprovalsPage)
      }
    ];
  }

  override services(): CorpPluginServiceEntry[] {
    return [
      {
        id: 'approvals',
        label: 'Approbations',
        sub: 'File maker / checker',
        icon: 'pi pi-check-square',
        route: '/app/approvals',
        group: 'Pilotage',
        nav: true,
        showOnHome: true,
        quickAction: true,
        featured: true,
        order: 2
      }
    ];
  }

  override capabilities(): CorpPluginCapability[] {
    return [
      {
        id: 'APPROVALS',
        label: 'Approbations',
        route: '/app/approvals',
        icon: 'pi pi-check-square'
      }
    ];
  }
}
