import type { Type } from '@angular/core';
import type { Route } from '@angular/router';
import type { CorpFeatureGroup } from '../catalog/corp-features';

/** Route déclarée par un plugin — montée sous `/app`. */
export interface CorpPluginRoute {
  path: string;
  loadComponent?: () => Promise<Type<unknown>>;
  children?: Route[];
}

/**
 * Entrée catalogue (nav / home / Services) — champs 1:1 avec `CorpFeature`.
 */
export interface CorpPluginServiceEntry {
  id: string;
  label: string;
  sub: string;
  icon: string;
  /** Chemin absolu shell, ex. `/app/transfers`. */
  route: string;
  group: CorpFeatureGroup;
  nav?: boolean;
  showOnHome?: boolean;
  quickAction?: boolean;
  quickAccent?: boolean;
  featured?: boolean;
  order?: number;
}

/** Produit payment-2 servi par ce plugin. */
export interface CorpPluginCapability {
  id: string;
  label?: string;
  route?: string;
  aliases?: string[];
  icon?: string;
}

/**
 * Contrat plugin corporate — miroir allégé de MobilePlugin / CatalogPlugin.
 */
export interface CorpPlugin {
  id: string;
  name: string;
  version: string;
  initialize(): Promise<void>;
  routes(): CorpPluginRoute[];
  services(): CorpPluginServiceEntry[];
  capabilities(): CorpPluginCapability[];
  destroy(): Promise<void>;
}

/** Base feature — routes + services + capabilities. */
export abstract class CatalogPlugin implements CorpPlugin {
  abstract readonly id: string;
  abstract readonly name: string;
  readonly version = '1.0.0';

  initialize(): Promise<void> {
    return Promise.resolve();
  }

  routes(): CorpPluginRoute[] {
    return [];
  }

  services(): CorpPluginServiceEntry[] {
    return [];
  }

  capabilities(): CorpPluginCapability[] {
    return [];
  }

  destroy(): Promise<void> {
    return Promise.resolve();
  }
}
