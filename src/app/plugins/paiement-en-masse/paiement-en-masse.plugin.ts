import {
  CatalogPlugin,
  type CorpPluginCapability,
  type CorpPluginRoute,
  type CorpPluginServiceEntry
} from '../../core/plugin';
import {
  PAIEMENT_EN_MASSE_FALLBACK_NAME,
  PAIEMENT_EN_MASSE_PRODUCT_CODE
} from './product';

/** Plugin corporate « Paiement en masse » — `/app/paiement-en-masse`. */
export class PaiementEnMassePlugin extends CatalogPlugin {
  readonly id = 'paiement-en-masse';
  readonly name = PAIEMENT_EN_MASSE_FALLBACK_NAME;

  override routes(): CorpPluginRoute[] {
    return [
      {
        path: 'paiement-en-masse',
        loadComponent: () =>
          import('./pages/paiement-en-masse.page').then((m) => m.PaiementEnMassePage)
      }
    ];
  }

  override services(): CorpPluginServiceEntry[] {
    return [
      {
        id: 'paiement-en-masse',
        label: 'Paiement en masse',
        sub: 'Salaires et virements groupés',
        icon: 'pi pi-list',
        route: '/app/paiement-en-masse',
        group: 'Paiements',
        nav: true,
        showOnHome: true,
        quickAction: true,
        featured: true,
        order: 21
      }
    ];
  }

  override capabilities(): CorpPluginCapability[] {
    return [
      {
        id: PAIEMENT_EN_MASSE_PRODUCT_CODE,
        label: PAIEMENT_EN_MASSE_FALLBACK_NAME,
        route: '/app/paiement-en-masse',
        icon: 'pi pi-list'
      }
    ];
  }
}
