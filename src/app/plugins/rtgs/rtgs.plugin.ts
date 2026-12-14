import {
  CatalogPlugin,
  type CorpPluginCapability,
  type CorpPluginRoute,
  type CorpPluginServiceEntry
} from '../../core/plugin';
import { RTGS_FALLBACK_NAME, RTGS_PRODUCT_CODE } from './product';

/** RTGS — `/app/transfers/rtgs`. */
export class RtgsPlugin extends CatalogPlugin {
  readonly id = 'rtgs';
  readonly name = RTGS_FALLBACK_NAME;

  override routes(): CorpPluginRoute[] {
    return [
      {
        path: 'transfers/rtgs',
        loadComponent: () =>
          import('../../feature/transfers/rtgs.page').then((m) => m.RtgsPage)
      }
    ];
  }

  override services(): CorpPluginServiceEntry[] {
    return [
      {
        id: 'rtgs',
        label: 'RTGS',
        sub: 'Temps réel grand montant',
        icon: 'pi pi-bolt',
        route: '/app/transfers/rtgs',
        group: 'Transferts',
        showOnHome: true,
        quickAction: true,
        featured: true,
        order: 11
      }
    ];
  }

  override capabilities(): CorpPluginCapability[] {
    return [
      {
        id: RTGS_PRODUCT_CODE,
        label: RTGS_FALLBACK_NAME,
        route: '/app/transfers/rtgs',
        icon: 'pi pi-bolt'
      }
    ];
  }
}
