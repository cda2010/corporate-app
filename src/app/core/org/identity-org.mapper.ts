import type {
  IdentityAliasDto,
  IdentityBundle,
  IdentityOrgNodeDto,
  IdentityPartyDto,
  IdentityUserDto
} from '../api/payment2-api.client';
import {
  normalizeDirectoryUser,
  type CorpDirRole,
  type CorpDirectoryUser,
  type OrgAccessMode,
  type OrgAccount,
  type OrgNode,
  type OrgNodeType
} from './org-tree.model';

export interface IdentityIdMaps {
  /** code métier (H001) → UUID Identity */
  codeToUuid: Record<string, string>;
  /** UUID → code métier */
  uuidToCode: Record<string, string>;
  /** username → user UUID */
  usernameToUserId: Record<string, string>;
}

export interface MappedIdentity {
  tree: OrgNode;
  users: CorpDirectoryUser[];
  maps: IdentityIdMaps;
}

/** Convertit le snapshot Identity API vers le modèle UI corporate. */
export function mapIdentityBundle(bundle: IdentityBundle): MappedIdentity | null {
  const maps: IdentityIdMaps = {
    codeToUuid: {},
    uuidToCode: {},
    usernameToUserId: {}
  };

  const roots = (bundle.tree ?? []).filter((n) => n.active !== false);
  const holding =
    roots.find((n) => n.type === 'GROUP') ??
    roots.find((n) => !n.parentId) ??
    null;
  if (!holding) return null;

  indexNode(holding, maps);
  for (const r of roots) {
    if (r.id !== holding.id) indexNode(r, maps);
  }

  const aliasesByOwnerUuid = new Map<string, IdentityAliasDto[]>();
  for (const a of bundle.aliases ?? []) {
    if (!a.active || a.ownerKind !== 'ORG') continue;
    const list = aliasesByOwnerUuid.get(a.ownerId) ?? [];
    list.push(a);
    aliasesByOwnerUuid.set(a.ownerId, list);
  }

  const tree = toOrgNode(holding, aliasesByOwnerUuid, maps);

  const partyById = new Map((bundle.parties ?? []).map((p) => [p.id, p]));
  const membershipsByUser = new Map<string, { orgNodeId: string; scope: string }[]>();
  for (const m of bundle.memberships ?? []) {
    if (!m.active) continue;
    const list = membershipsByUser.get(m.userId) ?? [];
    list.push({ orgNodeId: m.orgNodeId, scope: m.scope });
    membershipsByUser.set(m.userId, list);
  }

  const users: CorpDirectoryUser[] = (bundle.users ?? [])
    .filter((u) => u.audience === 'CORPORATE')
    .map((u) => mapUser(u, partyById.get(u.partyId), membershipsByUser.get(u.id) ?? [], maps))
    .filter((u): u is CorpDirectoryUser => !!u);

  return { tree, users, maps };
}

function indexNode(node: IdentityOrgNodeDto, maps: IdentityIdMaps): void {
  maps.codeToUuid[node.code] = node.id;
  maps.uuidToCode[node.id] = node.code;
  for (const c of node.children ?? []) indexNode(c, maps);
}

function toOrgNode(
  node: IdentityOrgNodeDto,
  aliasesByOwner: Map<string, IdentityAliasDto[]>,
  maps: IdentityIdMaps
): OrgNode {
  const accountList: OrgAccount[] = (aliasesByOwner.get(node.id) ?? []).map((a) => ({
    id: a.aliasCode.replace(/^ALIAS-/, '') || a.aliasCode,
    label: a.label,
    currency: a.currency || 'XOF',
    iban: a.aliasType === 'IBAN' ? a.externalRef : a.externalRef,
    balance: 0,
    rail: (a.providerCode || 'CORIS_BANK').trim().toUpperCase()
  }));

  const type: OrgNodeType =
    node.type === 'GROUP' ? 'GROUP' : 'LEGAL_ENTITY';

  const children = (node.children ?? [])
    .filter((c) => c.active !== false)
    .filter((c) => c.type === 'GROUP' || c.type === 'LEGAL_ENTITY' || c.type === 'BRANCH')
    .map((c) => toOrgNode(c, aliasesByOwner, maps));

  return {
    id: node.code,
    name: node.name,
    type,
    accountList,
    accounts: accountList.length,
    children
  };
}

function mapUser(
  u: IdentityUserDto,
  party: IdentityPartyDto | undefined,
  memberships: { orgNodeId: string; scope: string }[],
  maps: IdentityIdMaps
): CorpDirectoryUser | null {
  maps.usernameToUserId[u.username.toLowerCase()] = u.id;
  const role = normalizeRole(u.role);
  const scopes = memberships
    .map((m) => {
      const entityId = maps.uuidToCode[m.orgNodeId];
      if (!entityId) return null;
      return {
        entityId,
        access: (m.scope as OrgAccessMode) || 'DIRECT'
      };
    })
    .filter((s): s is { entityId: string; access: OrgAccessMode } => !!s);

  return normalizeDirectoryUser({
    id: u.id,
    name: party?.displayName || u.username,
    email: party?.email || `${u.username}@identity.local`,
    role,
    active: u.enabled,
    scopes,
    username: u.username,
    partyId: u.partyId
  });
}

function normalizeRole(role: string): CorpDirRole {
  const r = role.toUpperCase();
  if (
    r === 'GROUP_ADMIN' ||
    r === 'TREASURER' ||
    r === 'ACCOUNTANT' ||
    r === 'MAKER' ||
    r === 'CHECKER' ||
    r === 'ADMIN' ||
    r === 'VIEWER'
  ) {
    return r;
  }
  return 'VIEWER';
}
