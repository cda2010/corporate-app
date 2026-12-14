import {
  CatalogPlugin,
  type CorpPluginCapability,
  type CorpPluginRoute,
  type CorpPluginServiceEntry
} from '../../core/plugin';

/** Achats partenaires — `/app/marketplace`. */
export class MarketplacePlugin extends CatalogPlugin {
  readonly id = 'marketplace';
  readonly name = 'Marketplace';

  override routes(): CorpPluginRoute[] {
    return [
      {
        path: 'marketplace',
        loadComponent: () =>
          import('../../feature/marketplace/marketplace.page').then((m) => m.MarketplacePage)
      }
    ];
  }

  override services(): CorpPluginServiceEntry[] {
    return [
      {
        id: 'marketplace',
        label: 'Marketplace',
        sub: 'Achats partenaires',
        icon: 'pi pi-shopping-bag',
        route: '/app/marketplace',
        group: 'Paiements',
        showOnHome: true,
        order: 41
      }
    ];
  }

  override capabilities(): CorpPluginCapability[] {
    return [
      {
        id: 'MARKETPLACE',
        label: 'Marketplace',
        route: '/app/marketplace',
        icon: 'pi pi-shopping-bag'
      }
    ];
  }
}
