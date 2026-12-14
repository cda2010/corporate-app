import {
  CatalogPlugin,
  type CorpPluginCapability,
  type CorpPluginRoute,
  type CorpPluginServiceEntry
} from '../../core/plugin';
import { TRANSFER_FALLBACK_NAME, TRANSFER_PRODUCT_CODE } from './product';

/** Virement ACCOUNT_TRANSFER — `/app/transfers`. */
export class TransferPlugin extends CatalogPlugin {
  readonly id = 'transfer';
  readonly name = TRANSFER_FALLBACK_NAME;

  override routes(): CorpPluginRoute[] {
    return [
      {
        path: 'transfers',
        loadComponent: () =>
          import('../../feature/transfers/transfers.page').then((m) => m.TransfersPage)
      }
    ];
  }

  override services(): CorpPluginServiceEntry[] {
    return [
      {
        id: 'transfers',
        label: 'Virements',
        sub: 'Domestique compte à compte',
        icon: 'pi pi-send',
        route: '/app/transfers',
        group: 'Transferts',
        nav: true,
        showOnHome: true,
        quickAction: true,
        quickAccent: true,
        featured: true,
        order: 10
      }
    ];
  }

  override capabilities(): CorpPluginCapability[] {
    return [
      {
        id: TRANSFER_PRODUCT_CODE,
        label: TRANSFER_FALLBACK_NAME,
        route: '/app/transfers',
        icon: 'pi pi-send'
      }
    ];
  }
}
