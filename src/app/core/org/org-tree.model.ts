/** Arborescence corporate — holding / filiales / comptes. */

export type OrgNodeType = 'GROUP' | 'LEGAL_ENTITY';

export interface OrgAccount {
  id: string;
  label: string;
  currency: string;
  iban?: string;
  balance?: number;
  /** Rail / provider payment-2 (ex. CORIS_BANK). */
  rail?: string;
}

export interface OrgNode {
  id: string;
  name: string;
  type: OrgNodeType;
  /** @deprecated dérivé de accountList — conservé pour compat JSON simple */
  accounts?: number;
  accountList?: OrgAccount[];
  children: OrgNode[];
}

/** Modes d’accès sur un nœud de scope. */
export type OrgAccessMode = 'DIRECT' | 'DESCENDANTS' | 'SUBTREE';

/**
 * Roles portail corporate (périmètre + métier).
 * Legacy MAKER/CHECKER/ADMIN/VIEWER conservés pour migration.
 */
export type CorpDirRole =
  | 'GROUP_ADMIN'
  | 'TREASURER'
  | 'ACCOUNTANT'
  | 'MAKER'
  | 'CHECKER'
  | 'ADMIN'
  | 'VIEWER';

/** Une entrée de scope : nœud + mode d’héritage. */
export interface OrgScopeGrant {
  entityId: string;
  access: OrgAccessMode;
}

export interface CorpDirectoryUser {
  id: string;
  name: string;
  email: string;
  role: CorpDirRole;
  active: boolean;
  /** Scopes avec héritage (DIRECT / DESCENDANTS / SUBTREE). */
  scopes: OrgScopeGrant[];
  /** @deprecated migré vers scopes */
  entityIds?: string[];
  /** Identity channel username (Keycloak preferred_username). */
  username?: string;
  /** Party Identity liée (displayName / email). */
  partyId?: string;
}

export const CORP_DIR_ROLES: { code: CorpDirRole; label: string; blurb: string }[] = [
  {
    code: 'GROUP_ADMIN',
    label: 'GROUP_ADMIN',
    blurb: 'Admin holding — voit typiquement tout le sous-arbre'
  },
  {
    code: 'TREASURER',
    label: 'TREASURER',
    blurb: 'Trésorier — plusieurs entités / pays'
  },
  {
    code: 'ACCOUNTANT',
    label: 'ACCOUNTANT',
    blurb: 'Comptable — une entité et ses comptes'
  },
  { code: 'MAKER', label: 'MAKER', blurb: 'Initiateur (legacy)' },
  { code: 'CHECKER', label: 'CHECKER', blurb: 'Validateur (legacy)' },
  { code: 'ADMIN', label: 'ADMIN', blurb: 'Admin (legacy → GROUP_ADMIN)' },
  { code: 'VIEWER', label: 'VIEWER', blurb: 'Lecture seule (legacy)' }
];

export const ACCESS_MODES: { code: OrgAccessMode; label: string; blurb: string }[] = [
  { code: 'DIRECT', label: 'DIRECT', blurb: 'Uniquement ce nœud (et ses comptes)' },
  {
    code: 'DESCENDANTS',
    label: 'DESCENDANTS',
    blurb: 'Uniquement les descendants (pas le nœud lui-même)'
  },
  {
    code: 'SUBTREE',
    label: 'SUBTREE',
    blurb: 'Le nœud + tout son sous-arbre'
  }
];

/** Arbre vide tant qu'Identity n'a pas répondu. */
export function emptyOrgTree(): OrgNode {
  return { id: '', name: '', type: 'GROUP', children: [], accountList: [] };
}

export function accountCountOf(node: OrgNode): number {
  if (node.accountList?.length) return node.accountList.length;
  return node.accounts ?? 0;
}

export function countEntities(node: OrgNode): number {
  let n = node.type === 'LEGAL_ENTITY' ? 1 : 0;
  for (const c of node.children ?? []) n += countEntities(c);
  return n;
}

export function countAccounts(node: OrgNode): number {
  let n = accountCountOf(node);
  for (const c of node.children ?? []) n += countAccounts(c);
  return n;
}

export function listLegalEntities(node: OrgNode): OrgNode[] {
  const out: OrgNode[] = [];
  if (node.type === 'LEGAL_ENTITY') out.push(node);
  for (const c of node.children ?? []) out.push(...listLegalEntities(c));
  return out;
}

export function listAllNodes(node: OrgNode): OrgNode[] {
  const out: OrgNode[] = [node];
  for (const c of node.children ?? []) out.push(...listAllNodes(c));
  return out;
}

export function flattenOrg(node: OrgNode, depth = 0): { node: OrgNode; depth: number }[] {
  const rows = [{ node, depth }];
  for (const c of node.children ?? []) {
    rows.push(...flattenOrg(c, depth + 1));
  }
  return rows;
}

export function findNode(root: OrgNode, id: string): OrgNode | null {
  if (root.id === id) return root;
  for (const c of root.children ?? []) {
    const f = findNode(c, id);
    if (f) return f;
  }
  return null;
}

export function cloneOrg(node: OrgNode): OrgNode {
  return JSON.parse(JSON.stringify(node)) as OrgNode;
}

export function formatAmount(n: number | undefined, currency = 'XOF'): string {
  if (n == null) return '—';
  const formatted = String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  if (currency === 'XOF') return `${formatted} F CFA`;
  return `${formatted} ${currency}`;
}

/** Collecte les ids descendants (sans le nœud racine). */
export function descendantIds(node: OrgNode): string[] {
  const out: string[] = [];
  for (const c of node.children ?? []) {
    out.push(c.id, ...descendantIds(c));
  }
  return out;
}

/** Collecte nœud + descendants. */
export function subtreeIds(node: OrgNode): string[] {
  return [node.id, ...descendantIds(node)];
}

/**
 * Résout l’ensemble des nœuds visibles pour un utilisateur.
 * Union de tous les grants (DIRECT | DESCENDANTS | SUBTREE).
 */
export function resolveAccessibleNodeIds(
  root: OrgNode,
  scopes: OrgScopeGrant[] | undefined | null
): Set<string> {
  const visible = new Set<string>();
  for (const grant of scopes ?? []) {
    const node = findNode(root, grant.entityId);
    if (!node) continue;
    const mode = grant.access || 'DIRECT';
    if (mode === 'DIRECT') {
      visible.add(node.id);
    } else if (mode === 'DESCENDANTS') {
      for (const id of descendantIds(node)) visible.add(id);
    } else {
      for (const id of subtreeIds(node)) visible.add(id);
    }
  }
  return visible;
}

export function userCanSeeNode(
  root: OrgNode,
  user: Pick<CorpDirectoryUser, 'scopes'>,
  nodeId: string
): boolean {
  return resolveAccessibleNodeIds(root, user.scopes).has(nodeId);
}

/** Migre entityIds[] → scopes DIRECT. */
export function normalizeDirectoryUser(
  raw: Partial<CorpDirectoryUser> & { id: string }
): CorpDirectoryUser {
  let role = (raw.role || 'ACCOUNTANT') as CorpDirRole;
  if (role === 'ADMIN') role = 'GROUP_ADMIN';
  let scopes: OrgScopeGrant[] = Array.isArray(raw.scopes)
    ? raw.scopes
        .filter((s) => s?.entityId)
        .map((s) => ({
          entityId: s.entityId,
          access: (s.access as OrgAccessMode) || 'DIRECT'
        }))
    : [];
  if (!scopes.length && Array.isArray(raw.entityIds)) {
    scopes = raw.entityIds.map((entityId) => ({
      entityId,
      access: 'DIRECT' as const
    }));
  }
  return {
    id: raw.id,
    name: raw.name || raw.id,
    email: (raw.email || '').toLowerCase(),
    role,
    active: raw.active !== false,
    scopes,
    username: raw.username,
    partyId: raw.partyId
  };
}
