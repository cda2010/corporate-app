import {
  CatalogPlugin,
  type CorpPluginCapability,
  type CorpPluginRoute,
  type CorpPluginServiceEntry
} from '../../core/plugin';

/** Relevés et coordonnées — `/app/statements`. */
export class StatementsPlugin extends CatalogPlugin {
  readonly id = 'statements';
  readonly name = 'Relevés & RIB';

  override routes(): CorpPluginRoute[] {
    return [
      {
        path: 'statements',
        loadComponent: () =>
          import('../../feature/statements/statements.page').then((m) => m.StatementsPage)
      }
    ];
  }

  override services(): CorpPluginServiceEntry[] {
    return [
      {
        id: 'statements',
        label: 'Relevés & RIB',
        sub: 'Documents et coordonnées',
        icon: 'pi pi-id-card',
        route: '/app/statements',
        group: 'Trésorerie',
        showOnHome: true,
        order: 51
      }
    ];
  }

  override capabilities(): CorpPluginCapability[] {
    return [
      {
        id: 'STATEMENTS',
        label: 'Relevés & RIB',
        route: '/app/statements',
        icon: 'pi pi-id-card'
      }
    ];
  }
}
