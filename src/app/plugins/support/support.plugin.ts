import {
  CatalogPlugin,
  type CorpPluginCapability,
  type CorpPluginRoute,
  type CorpPluginServiceEntry
} from '../../core/plugin';

/** Aide et tickets — `/app/support`. */
export class SupportPlugin extends CatalogPlugin {
  readonly id = 'support';
  readonly name = 'Support';

  override routes(): CorpPluginRoute[] {
    return [
      {
        path: 'support',
        loadComponent: () => import('../../feature/support/support.page').then((m) => m.SupportPage)
      }
    ];
  }

  override services(): CorpPluginServiceEntry[] {
    return [
      {
        id: 'support',
        label: 'Support',
        sub: 'Aide et tickets',
        icon: 'pi pi-comments',
        route: '/app/support',
        group: 'Admin',
        nav: true,
        order: 70
      }
    ];
  }

  override capabilities(): CorpPluginCapability[] {
    return [
      {
        id: 'SUPPORT',
        label: 'Support',
        route: '/app/support',
        icon: 'pi pi-comments'
      }
    ];
  }
}
