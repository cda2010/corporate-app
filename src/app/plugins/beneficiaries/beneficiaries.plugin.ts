import {
  CatalogPlugin,
  type CorpPluginCapability,
  type CorpPluginRoute,
  type CorpPluginServiceEntry
} from '../../core/plugin';

/** Carnet de comptes — `/app/beneficiaries`. */
export class BeneficiariesPlugin extends CatalogPlugin {
  readonly id = 'beneficiaries';
  readonly name = 'Bénéficiaires';

  override routes(): CorpPluginRoute[] {
    return [
      {
        path: 'beneficiaries',
        loadComponent: () =>
          import('../../feature/beneficiaries/beneficiaries.page').then((m) => m.BeneficiariesPage)
      }
    ];
  }

  override services(): CorpPluginServiceEntry[] {
    return [
      {
        id: 'beneficiaries',
        label: 'Bénéficiaires',
        sub: 'Carnet de comptes',
        icon: 'pi pi-users',
        route: '/app/beneficiaries',
        group: 'Transferts',
        nav: true,
        order: 30
      }
    ];
  }

  override capabilities(): CorpPluginCapability[] {
    return [
      {
        id: 'BENEFICIARIES',
        label: 'Bénéficiaires',
        route: '/app/beneficiaries',
        icon: 'pi pi-users'
      }
    ];
  }
}
