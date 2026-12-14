import { Injectable, signal } from '@angular/core';
import { Route } from '@angular/router';
import type { CorpFeature } from '../catalog/corp-features';
import { setPluginFeatures } from '../catalog/corp-features';
import type {
  CorpPlugin,
  CorpPluginCapability,
  CorpPluginRoute,
  CorpPluginServiceEntry
} from './plugin.types';

@Injectable({ providedIn: 'root' })
export class PluginManagerService {
  private readonly registry = new Map<string, CorpPlugin>();
  private readonly capabilityMap = new Map<string, CorpPluginCapability>();

  readonly loadedIds = signal<string[]>([]);
  readonly services = signal<CorpFeature[]>([]);
  private readonly pluginRoutes = signal<Route[]>([]);

  register(plugin: CorpPlugin): void {
    this.registry.set(plugin.id, plugin);
  }

  get(id: string): CorpPlugin | undefined {
    return this.registry.get(id);
  }

  getAll(): CorpPlugin[] {
    return Array.from(this.registry.values());
  }

  /**
   * Initialise les plugins enregistrés, collecte routes / services / capabilities.
   */
  async bootstrap(): Promise<Route[]> {
    const routes: Route[] = [];
    const serviceEntries: CorpFeature[] = [];
    const loaded: string[] = [];
    this.capabilityMap.clear();

    for (const plugin of this.registry.values()) {
      await plugin.initialize();

      for (const r of plugin.routes()) {
        routes.push(this.toAngularRoute(r));
      }

      for (const s of plugin.services()) {
        serviceEntries.push(this.toCorpFeature(s));
      }

      for (const c of plugin.capabilities()) {
        this.capabilityMap.set(c.id, c);
        for (const alias of c.aliases ?? []) {
          this.capabilityMap.set(alias, c);
        }
      }

      loaded.push(plugin.id);
    }

    serviceEntries.sort((a, b) => (a.order ?? 100) - (b.order ?? 100));

    this.pluginRoutes.set(routes);
    this.services.set(serviceEntries);
    this.loadedIds.set(loaded);
    setPluginFeatures(serviceEntries);

    return routes;
  }

  /** Routes Angular collectées au dernier bootstrap. */
  routes(): Route[] {
    return this.pluginRoutes();
  }

  /** Services plugins sous forme CorpFeature. */
  servicesAsFeatures(): CorpFeature[] {
    return this.services();
  }

  /** Map code produit → capability. */
  capabilities(): ReadonlyMap<string, CorpPluginCapability> {
    return this.capabilityMap;
  }

  capability(productCode: string): CorpPluginCapability | undefined {
    return this.capabilityMap.get(productCode);
  }

  private toAngularRoute(r: CorpPluginRoute): Route {
    const route: Route = { path: r.path };
    if (r.loadComponent) {
      route.loadComponent = r.loadComponent;
    }
    if (r.children?.length) {
      route.children = r.children;
    }
    return route;
  }

  private toCorpFeature(s: CorpPluginServiceEntry): CorpFeature {
    return {
      id: s.id,
      label: s.label,
      sub: s.sub,
      icon: s.icon,
      route: s.route,
      group: s.group,
      nav: s.nav,
      showOnHome: s.showOnHome,
      quickAction: s.quickAction,
      quickAccent: s.quickAccent,
      featured: s.featured,
      order: s.order
    };
  }
}
