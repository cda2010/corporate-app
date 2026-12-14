/**
 * Catalogue features corporate — shell chrome + plugins.
 * Les features métier (virements, factures…) viennent des plugins au bootstrap.
 */

export type CorpFeatureGroup =
  | 'Pilotage'
  | 'Transferts'
  | 'Paiements'
  | 'Trésorerie'
  | 'Admin';

export interface CorpGroupMeta {
  title: CorpFeatureGroup;
  blurb: string;
  icon: string;
  /** Teinte d’accent pour l’icône de groupe */
  tone: 'cyan' | 'blue' | 'ink' | 'warn' | 'ok';
}

export const CORP_GROUP_META: Record<CorpFeatureGroup, CorpGroupMeta> = {
  Pilotage: {
    title: 'Pilotage',
    blurb: 'Validation et suivi des opérations en cours',
    icon: 'pi pi-check-square',
    tone: 'warn'
  },
  Transferts: {
    title: 'Transferts',
    blurb: 'Virements domestiques, RTGS, SWIFT et carnet',
    icon: 'pi pi-send',
    tone: 'cyan'
  },
  Paiements: {
    title: 'Paiements',
    blurb: 'Factures, masse, échéanciers et marketplace',
    icon: 'pi pi-wallet',
    tone: 'blue'
  },
  Trésorerie: {
    title: 'Trésorerie',
    blurb: 'Historique, relevés et documents bancaires',
    icon: 'pi pi-chart-line',
    tone: 'ok'
  },
  Admin: {
    title: 'Admin',
    blurb: 'Utilisateurs, droits et assistance',
    icon: 'pi pi-cog',
    tone: 'ink'
  }
};

export interface CorpFeature {
  id: string;
  label: string;
  sub: string;
  icon: string;
  route: string;
  group: CorpFeatureGroup;
  /** Visible dans la sidebar principale */
  nav?: boolean;
  /** Tuile sur l’accueil (comme showOnHome mobile) */
  showOnHome?: boolean;
  /** Slot actions rapides accueil */
  quickAction?: boolean;
  /** Accent cyan sur l’action rapide (ex. Envoyer) */
  quickAccent?: boolean;
  /** Mis en avant en tête du catalogue Services */
  featured?: boolean;
  /** Ordre d’affichage (plugins) */
  order?: number;
}

/** Entrées shell uniquement — accueil, catalogue, journal. Le métier vient des plugins. */
export const SHELL_FEATURES: CorpFeature[] = [
  {
    id: 'home',
    label: 'Accueil',
    sub: 'Soldes et raccourcis',
    icon: 'pi pi-home',
    route: '/app/dashboard',
    group: 'Pilotage',
    nav: true,
    order: 0
  },
  {
    id: 'services',
    label: 'Services',
    sub: 'Catalogue des opérations',
    icon: 'pi pi-th-large',
    route: '/app/services',
    group: 'Pilotage',
    nav: true,
    order: 1
  },
  {
    id: 'history',
    label: 'Historique',
    sub: 'Toutes les opérations',
    icon: 'pi pi-history',
    route: '/app/history',
    group: 'Trésorerie',
    nav: true,
    order: 50
  }
];

/**
 * Catalogue complet (shell + plugins).
 * Reconstruit au bootstrap via `setPluginFeatures`.
 */
export let CORP_FEATURES: CorpFeature[] = [...SHELL_FEATURES];

/** Appelé par PluginManagerService après bootstrap. */
export function setPluginFeatures(pluginFeatures: CorpFeature[]): void {
  CORP_FEATURES = [...SHELL_FEATURES, ...pluginFeatures].sort(
    (a, b) => (a.order ?? 100) - (b.order ?? 100)
  );
}

export const CORP_GROUP_ORDER: CorpFeatureGroup[] = [
  'Pilotage',
  'Transferts',
  'Paiements',
  'Trésorerie',
  'Admin'
];

export function navFeatures(): CorpFeature[] {
  return CORP_FEATURES.filter((f) => f.nav);
}

export function homeTiles(): CorpFeature[] {
  return CORP_FEATURES.filter((f) => f.showOnHome);
}

export function quickActions(): CorpFeature[] {
  return CORP_FEATURES.filter((f) => f.quickAction);
}

export function featuredServices(): CorpFeature[] {
  return CORP_FEATURES.filter((f) => f.featured);
}

export function catalogServices(): CorpFeature[] {
  return CORP_FEATURES.filter((f) => f.id !== 'home' && f.id !== 'services');
}

export function servicesByGroup(): { meta: CorpGroupMeta; items: CorpFeature[] }[] {
  return CORP_GROUP_ORDER.map((title) => ({
    meta: CORP_GROUP_META[title],
    items: CORP_FEATURES.filter((f) => f.group === title && f.id !== 'home' && f.id !== 'services')
  })).filter((g) => g.items.length > 0);
}

export function featureMeta(route: string): [string, string] {
  const f = CORP_FEATURES.find((x) => x.route === route);
  return f ? [f.label, f.sub] : ['Coris Corporate', 'Portail entreprise'];
}
