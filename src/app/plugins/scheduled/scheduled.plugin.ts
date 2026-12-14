import {
  CatalogPlugin,
  type CorpPluginCapability,
  type CorpPluginRoute,
  type CorpPluginServiceEntry
} from '../../core/plugin';

/** Échéanciers — `/app/scheduled`. */
export class ScheduledPlugin extends CatalogPlugin {
  readonly id = 'scheduled';
  readonly name = 'Paiements programmés';

  override routes(): CorpPluginRoute[] {
    return [
      {
        path: 'scheduled',
        loadComponent: () =>
          import('../../feature/scheduled/scheduled.page').then((m) => m.ScheduledPage)
      }
    ];
  }

  override services(): CorpPluginServiceEntry[] {
    return [
      {
        id: 'scheduled',
        label: 'Paiements programmés',
        sub: 'Échéanciers et récurrences',
        icon: 'pi pi-calendar',
        route: '/app/scheduled',
        group: 'Paiements',
        showOnHome: true,
        order: 40
      }
    ];
  }

  override capabilities(): CorpPluginCapability[] {
    return [
      {
        id: 'SCHEDULED_PAYMENTS',
        label: 'Paiements programmés',
        route: '/app/scheduled',
        icon: 'pi pi-calendar'
      }
    ];
  }
}
