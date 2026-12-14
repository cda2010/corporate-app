import {
  CatalogPlugin,
  type CorpPluginCapability,
  type CorpPluginRoute,
  type CorpPluginServiceEntry
} from '../../core/plugin';
import { BILL_PAYMENT_FALLBACK_NAME, BILL_PAYMENT_PRODUCT_CODE } from './product';

/** Paiement de factures — `/app/bills`. */
export class BillPaymentPlugin extends CatalogPlugin {
  readonly id = 'bill-payment';
  readonly name = BILL_PAYMENT_FALLBACK_NAME;

  override routes(): CorpPluginRoute[] {
    return [
      {
        path: 'bills',
        loadComponent: () => import('../../feature/bills/bills.page').then((m) => m.BillsPage)
      }
    ];
  }

  override services(): CorpPluginServiceEntry[] {
    return [
      {
        id: 'bills',
        label: 'Factures',
        sub: 'Facturiers et échéances',
        icon: 'pi pi-file',
        route: '/app/bills',
        group: 'Paiements',
        nav: true,
        showOnHome: true,
        quickAction: true,
        featured: true,
        order: 20
      }
    ];
  }

  override capabilities(): CorpPluginCapability[] {
    return [
      {
        id: BILL_PAYMENT_PRODUCT_CODE,
        aliases: ['PAIEMENT_FACTURE'],
        label: BILL_PAYMENT_FALLBACK_NAME,
        route: '/app/bills',
        icon: 'pi pi-file'
      }
    ];
  }
}
