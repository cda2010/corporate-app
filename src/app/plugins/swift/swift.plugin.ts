import {
  CatalogPlugin,
  type CorpPluginCapability,
  type CorpPluginRoute,
  type CorpPluginServiceEntry
} from '../../core/plugin';
import { SWIFT_FALLBACK_NAME, SWIFT_PRODUCT_CODE } from './product';

/** SWIFT international — `/app/transfers/swift`. */
export class SwiftPlugin extends CatalogPlugin {
  readonly id = 'swift';
  readonly name = SWIFT_FALLBACK_NAME;

  override routes(): CorpPluginRoute[] {
    return [
      {
        path: 'transfers/swift',
        loadComponent: () =>
          import('../../feature/transfers/swift.page').then((m) => m.SwiftPage)
      }
    ];
  }

  override services(): CorpPluginServiceEntry[] {
    return [
      {
        id: 'swift',
        label: 'SWIFT',
        sub: 'Virements internationaux',
        icon: 'pi pi-globe',
        route: '/app/transfers/swift',
        group: 'Transferts',
        showOnHome: true,
        order: 12
      }
    ];
  }

  override capabilities(): CorpPluginCapability[] {
    return [
      {
        id: SWIFT_PRODUCT_CODE,
        aliases: ['INTERNATIONAL_TRANSFER'],
        label: SWIFT_FALLBACK_NAME,
        route: '/app/transfers/swift',
        icon: 'pi pi-globe'
      }
    ];
  }
}
