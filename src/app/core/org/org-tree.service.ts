import { Injectable, computed, inject, signal } from '@angular/core';
import { catchError, firstValueFrom, of } from 'rxjs';
import { Payment2ApiClient } from '../api/payment2-api.client';
import { mapIdentityBundle, type IdentityIdMaps } from './identity-org.mapper';
import {
  emptyOrgTree,
  accountCountOf,
  cloneOrg,
  countAccounts,
  countEntities,
  findNode,
  flattenOrg,
  listAllNodes,
  listLegalEntities,
  normalizeDirectoryUser,
  resolveAccessibleNodeIds,
  type CorpDirRole,
  type CorpDirectoryUser,
  type OrgAccount,
  type OrgAccessMode,
  type OrgNode,
  type OrgNodeType,
  type OrgScopeGrant
} from './org-tree.model';

@Injectable({ providedIn: 'root' })
export class OrgTreeService {
  private readonly api = inject(Payment2ApiClient);

  private readonly treeSignal = signal<OrgNode>(emptyOrgTree());
  private readonly selectedIdSignal = signal<string>('');
  private readonly usersSignal = signal<CorpDirectoryUser[]>([]);
  private readonly activeUserIdSignal = signal<string | null>(null);
  private readonly loadingSignal = signal(false);
  private readonly sourceSignal = signal<'api' | 'local'>('local');
  private maps: IdentityIdMaps = { codeToUuid: {}, uuidToCode: {}, usernameToUserId: {} };

  readonly tree = this.treeSignal.asReadonly();
  readonly selectedId = this.selectedIdSignal.asReadonly();
  readonly users = this.usersSignal.asReadonly();
  readonly activeUserId = this.activeUserIdSignal.asReadonly();
  readonly loading = this.loadingSignal.asReadonly();
  /** `api` = hydraté depuis Identity ; `local` = fallback démo. */
  readonly source = this.sourceSignal.asReadonly();

  readonly selected = computed(() => {
    const id = this.selectedIdSignal();
    return findNode(this.treeSignal(), id) ?? this.treeSignal();
  });

  readonly legalEntities = computed(() => listLegalEntities(this.treeSignal()));
  readonly allNodes = computed(() => listAllNodes(this.treeSignal()));
  readonly entityCount = computed(() => countEntities(this.treeSignal()));
  readonly accountCount = computed(() => countAccounts(this.treeSignal()));
  readonly selectedAccounts = computed(() => this.selected().accountList ?? []);

  readonly activeUser = computed(() => {
    const id = this.activeUserIdSignal();
    if (!id) return this.usersSignal()[0] ?? null;
    return this.usersSignal().find((u) => u.id === id) ?? this.usersSignal()[0] ?? null;
  });

  readonly visibleNodeIds = computed(() => {
    const u = this.activeUser();
    if (!u) return new Set(listAllNodes(this.treeSignal()).map((n) => n.id));
    return resolveAccessibleNodeIds(this.treeSignal(), u.scopes);
  });

  readonly visibleRows = computed(() =>
    flattenOrg(this.treeSignal()).filter((r) => this.visibleNodeIds().has(r.node.id))
  );

  constructor() {
    void this.hydrateFromApi();
  }

  /** Charge org + users depuis `/api/v1/identity` (JWT requis). */
  async hydrateFromApi(tenantId = 'CORIS_DEMO'): Promise<boolean> {
    this.loadingSignal.set(true);
    try {
      const bundle = await firstValueFrom(
        this.api.loadIdentityBundle(tenantId).pipe(catchError(() => of(null)))
      );
      if (!bundle) {
        this.applyLocalFallback();
        return false;
      }
      const mapped = mapIdentityBundle(bundle);
      if (!mapped?.tree) {
        this.applyLocalFallback();
        return false;
      }
      this.maps = mapped.maps;
      this.treeSignal.set(mapped.tree);
      this.usersSignal.set(mapped.users);
      this.sourceSignal.set('api');
      const active = this.activeUserIdSignal();
      if (!active || !mapped.users.some((u) => u.id === active)) {
        this.setActiveUser(mapped.users.find((u) => u.active)?.id ?? mapped.users[0]?.id ?? null);
      }
      if (!findNode(mapped.tree, this.selectedIdSignal())) {
        this.select(mapped.tree.id);
      }
      this.ensureSelectedVisible();
      return true;
    } finally {
      this.loadingSignal.set(false);
    }
  }

  // ——— Tree ———

  setTree(tree: OrgNode): void {
    const next = cloneOrg(tree);
    this.normalize(next);
    this.treeSignal.set(next);
    if (!findNode(next, this.selectedIdSignal())) {
      this.select(next.id);
    }
    this.pruneUserScopes();
    this.ensureSelectedVisible();
  }

  importJson(raw: string | OrgNode): void {
    const parsed = typeof raw === 'string' ? (JSON.parse(raw) as OrgNode) : raw;
    if (!parsed?.id || !parsed?.name || !parsed?.type) {
      throw new Error('JSON invalide : id, name et type sont requis à la racine.');
    }
    if (parsed.type !== 'GROUP' && parsed.type !== 'LEGAL_ENTITY') {
      throw new Error('type doit être GROUP ou LEGAL_ENTITY.');
    }
    this.setTree({
      ...parsed,
      children: Array.isArray(parsed.children) ? parsed.children : []
    });
    this.sourceSignal.set('local');
  }

  exportJson(pretty = true): string {
    return JSON.stringify(this.treeSignal(), null, pretty ? 2 : 0);
  }

  async resetDemo(): Promise<void> {
    const ok = await this.hydrateFromApi();
    if (!ok) this.applyLocalFallback();
  }

  select(id: string): void {
    if (!findNode(this.treeSignal(), id)) return;
    this.selectedIdSignal.set(id);
  }

  async addChild(
    parentId: string,
    child: Omit<OrgNode, 'children'> & { children?: OrgNode[] }
  ): Promise<void> {
    const parentUuid = this.maps.codeToUuid[parentId];
    if (this.sourceSignal() === 'api' && parentUuid) {
      try {
        await firstValueFrom(
          this.api.createIdentityOrgNode({
            code: child.id.trim(),
            name: child.name.trim(),
            type: child.type,
            parentId: parentUuid
          })
        );
        await this.hydrateFromApi();
        return;
      } catch {
        /* fallback local */
      }
    }
    const root = cloneOrg(this.treeSignal());
    const parent = findNode(root, parentId);
    if (!parent) throw new Error('Nœud parent introuvable');
    if (parent.type === 'LEGAL_ENTITY' && child.type === 'GROUP') {
      throw new Error('Une entité légale ne peut pas contenir un groupe.');
    }
    parent.children = parent.children ?? [];
    if (findNode(root, child.id)) throw new Error(`L’identifiant ${child.id} existe déjà.`);
    const accountList = child.accountList ?? [];
    parent.children.push({
      id: child.id.trim(),
      name: child.name.trim(),
      type: child.type,
      accountList,
      accounts: accountList.length,
      children: child.children ?? []
    });
    this.setTree(root);
  }

  updateNode(
    id: string,
    patch: Partial<Pick<OrgNode, 'name' | 'type' | 'accounts' | 'accountList'>>
  ): void {
    const root = cloneOrg(this.treeSignal());
    const node = findNode(root, id);
    if (!node) throw new Error('Nœud introuvable');
    if (patch.name != null) node.name = patch.name.trim();
    if (patch.type != null) node.type = patch.type;
    if (patch.accountList) node.accountList = patch.accountList;
    node.accountList = node.accountList ?? [];
    node.accounts = accountCountOf(node);
    this.setTree(root);
  }

  removeNode(id: string): void {
    const root = cloneOrg(this.treeSignal());
    if (root.id === id) throw new Error('Impossible de supprimer la racine.');
    if (!this.removeFromParent(root, id)) throw new Error('Nœud introuvable');
    this.setTree(root);
  }

  // ——— Accounts ———

  async addAccount(nodeId: string, account: OrgAccount): Promise<void> {
    const ownerUuid = this.maps.codeToUuid[nodeId];
    if (this.sourceSignal() === 'api' && ownerUuid) {
      try {
        const aliasCode = account.id.startsWith('ALIAS-')
          ? account.id
          : `ALIAS-${account.id}`;
        await firstValueFrom(
          this.api.createIdentityAlias({
            aliasCode,
            label: account.label.trim(),
            aliasType: account.iban ? 'IBAN' : 'INTERNAL',
            externalRef: account.iban?.trim() || account.id,
            currency: (account.currency || 'XOF').trim().toUpperCase(),
            ownerKind: 'ORG',
            ownerId: ownerUuid,
            providerCode: 'CORIS_BANK'
          })
        );
        await this.hydrateFromApi();
        return;
      } catch {
        /* fallback local */
      }
    }
    const root = cloneOrg(this.treeSignal());
    const node = findNode(root, nodeId);
    if (!node) throw new Error('Nœud introuvable.');
    node.accountList = node.accountList ?? [];
    if (node.accountList.some((a) => a.id === account.id)) {
      throw new Error(`Le compte ${account.id} existe déjà.`);
    }
    node.accountList.push({
      id: account.id.trim(),
      label: account.label.trim(),
      currency: (account.currency || 'XOF').trim().toUpperCase(),
      iban: account.iban?.trim() || undefined,
      balance: account.balance ?? 0
    });
    node.accounts = node.accountList.length;
    this.setTree(root);
  }

  updateAccount(entityId: string, accountId: string, patch: Partial<OrgAccount>): void {
    const root = cloneOrg(this.treeSignal());
    const entity = findNode(root, entityId);
    if (!entity?.accountList) throw new Error('Entité introuvable');
    const acc = entity.accountList.find((a) => a.id === accountId);
    if (!acc) throw new Error('Compte introuvable');
    if (patch.label != null) acc.label = patch.label.trim();
    if (patch.currency != null) acc.currency = patch.currency.trim().toUpperCase();
    if (patch.iban != null) acc.iban = patch.iban.trim() || undefined;
    if (patch.balance != null) acc.balance = Number(patch.balance) || 0;
    entity.accounts = entity.accountList.length;
    this.setTree(root);
  }

  removeAccount(entityId: string, accountId: string): void {
    const root = cloneOrg(this.treeSignal());
    const entity = findNode(root, entityId);
    if (!entity?.accountList) throw new Error('Entité introuvable');
    entity.accountList = entity.accountList.filter((a) => a.id !== accountId);
    entity.accounts = entity.accountList.length;
    this.setTree(root);
  }

  // ——— Users / scopes ———

  setActiveUser(userId: string | null): void {
    this.activeUserIdSignal.set(userId);
    this.ensureSelectedVisible();
  }

  bindSessionUser(username: string): CorpDirectoryUser | null {
    const key = username.trim().toLowerCase();
    if (!key) return null;
    const users = this.usersSignal();
    const match =
      users.find((u) => (u.username || '').toLowerCase() === key) ||
      users.find((u) => this.maps.usernameToUserId[key] === u.id) ||
      users.find((u) => u.email.toLowerCase().startsWith(key + '@')) ||
      users.find((u) => u.name.toLowerCase() === key) ||
      users.find((u) => u.email.toLowerCase().includes(key)) ||
      null;
    if (match) this.setActiveUser(match.id);
    return match;
  }

  accessibleIdsFor(user: CorpDirectoryUser): Set<string> {
    return resolveAccessibleNodeIds(this.treeSignal(), user.scopes);
  }

  setUsers(users: CorpDirectoryUser[]): void {
    this.usersSignal.set(users.map((u) => normalizeDirectoryUser(u)));
  }

  async addUser(user: Omit<CorpDirectoryUser, 'id'> & { id?: string }): Promise<void> {
    if (this.sourceSignal() === 'api') {
      const code = `PERS-${(user.email.split('@')[0] || user.name).toUpperCase().replace(/\W+/g, '')}-${Date.now().toString(36)}`;
      const party = await firstValueFrom(
        this.api.createIdentityParty({
          code,
          kind: 'PERSON',
          displayName: user.name.trim(),
          email: user.email.trim().toLowerCase()
        })
      );
      const username =
        user.username?.trim() ||
        user.email.split('@')[0] ||
        user.name.trim().toLowerCase().replace(/\s+/g, '.');
      const created = await firstValueFrom(
        this.api.createIdentityUser({
          username,
          partyId: party.id,
          audience: 'CORPORATE',
          role: user.role
        })
      );
      if (user.active === false) {
        await firstValueFrom(this.api.updateIdentityUser(created.id, { enabled: false }));
      }
      const memberships = (user.scopes ?? [])
        .map((s) => {
          const orgUuid = this.maps.codeToUuid[s.entityId];
          return orgUuid ? { orgNodeId: orgUuid, scope: s.access } : null;
        })
        .filter((m): m is { orgNodeId: string; scope: OrgAccessMode } => !!m);
      if (memberships.length) {
        await firstValueFrom(this.api.replaceIdentityMemberships(created.id, memberships));
      }
      await this.hydrateFromApi();
      return;
    }
    const id = user.id?.trim() || `u${Date.now()}`;
    const list = [...this.usersSignal()];
    if (list.some((u) => u.id === id || u.email.toLowerCase() === user.email.trim().toLowerCase())) {
      throw new Error('Identifiant ou e-mail déjà utilisé.');
    }
    list.push(
      normalizeDirectoryUser({
        id,
        name: user.name.trim(),
        email: user.email.trim().toLowerCase(),
        role: user.role,
        active: user.active !== false,
        scopes: user.scopes ?? [],
        username: user.username
      })
    );
    this.setUsers(list);
  }

  async updateUser(id: string, patch: Partial<CorpDirectoryUser>): Promise<void> {
    const current = this.usersSignal().find((u) => u.id === id);
    if (!current) throw new Error('Utilisateur introuvable');

    if (this.sourceSignal() === 'api') {
      const nextRole = (patch.role as CorpDirRole) ?? current.role;
      const nextActive = patch.active ?? current.active;
      const nextName = patch.name?.trim() ?? current.name;
      const nextEmail = patch.email?.trim().toLowerCase() ?? current.email;
      const nextScopes = patch.scopes ?? current.scopes;

      await firstValueFrom(
        this.api.updateIdentityUser(id, { role: nextRole, enabled: nextActive })
      );
      if (current.partyId && (patch.name != null || patch.email != null)) {
        await firstValueFrom(
          this.api.updateIdentityParty(current.partyId, {
            displayName: nextName,
            email: nextEmail,
            active: nextActive
          })
        );
      }
      if (patch.scopes) {
        const memberships = nextScopes
          .map((s) => {
            const orgUuid = this.maps.codeToUuid[s.entityId];
            return orgUuid ? { orgNodeId: orgUuid, scope: s.access } : null;
          })
          .filter((m): m is { orgNodeId: string; scope: OrgAccessMode } => !!m);
        await firstValueFrom(this.api.replaceIdentityMemberships(id, memberships));
      }
      await this.hydrateFromApi();
      return;
    }

    this.setUsers(
      this.usersSignal().map((u) =>
        u.id !== id
          ? u
          : normalizeDirectoryUser({
              ...u,
              name: patch.name?.trim() ?? u.name,
              email: patch.email?.trim().toLowerCase() ?? u.email,
              role: (patch.role as CorpDirRole) ?? u.role,
              active: patch.active ?? u.active,
              scopes: patch.scopes ?? u.scopes
            })
      )
    );
  }

  async removeUser(id: string): Promise<void> {
    if (this.sourceSignal() === 'api') {
      await firstValueFrom(this.api.deactivateIdentityUser(id));
      await this.hydrateFromApi();
      if (this.activeUserIdSignal() === id) {
        this.setActiveUser(this.usersSignal().find((u) => u.active)?.id ?? null);
      }
      return;
    }
    this.setUsers(this.usersSignal().filter((u) => u.id !== id));
    if (this.activeUserIdSignal() === id) {
      this.setActiveUser(this.usersSignal()[0]?.id ?? null);
    }
  }

  httpErrorMessage(e: unknown): string {
    const err = e as { error?: { message?: string; detail?: string }; message?: string };
    return err?.error?.message || err?.error?.detail || err?.message || 'Erreur Identity';
  }

  usersForEntity(entityId: string): CorpDirectoryUser[] {
    const root = this.treeSignal();
    return this.usersSignal().filter((u) =>
      resolveAccessibleNodeIds(root, u.scopes).has(entityId)
    );
  }

  /** UUID Identity pour un code métier (H001…), si hydraté. */
  uuidForCode(code: string): string | undefined {
    return this.maps.codeToUuid[code];
  }

  private applyLocalFallback(): void {
    this.maps = { codeToUuid: {}, uuidToCode: {}, usernameToUserId: {} };
    this.setTree(emptyOrgTree());
    this.setUsers([]);
    this.sourceSignal.set('local');
  }

  private pruneUserScopes(): void {
    const valid = new Set(listAllNodes(this.treeSignal()).map((n) => n.id));
    const next = this.usersSignal().map((u) =>
      normalizeDirectoryUser({
        ...u,
        scopes: u.scopes.filter((s) => valid.has(s.entityId))
      })
    );
    this.setUsers(next);
  }

  private ensureSelectedVisible(): void {
    const visible = this.visibleNodeIds();
    if (visible.size && !visible.has(this.selectedIdSignal())) {
      const first = [...visible][0];
      if (first) this.select(first);
    }
  }

  private removeFromParent(node: OrgNode, id: string): boolean {
    const kids = node.children ?? [];
    const idx = kids.findIndex((c) => c.id === id);
    if (idx >= 0) {
      kids.splice(idx, 1);
      return true;
    }
    return kids.some((c) => this.removeFromParent(c, id));
  }

  private normalize(node: OrgNode): void {
    node.children = Array.isArray(node.children) ? node.children : [];
    node.accountList = Array.isArray(node.accountList) ? node.accountList : [];
    if (!node.accountList.length && (node.accounts ?? 0) > 0) {
      node.accountList = Array.from({ length: node.accounts! }, (_, i) => ({
        id: `${node.id}-C${String(i + 1).padStart(2, '0')}`,
        label: `Compte ${i + 1}`,
        currency: 'XOF',
        balance: 0
      }));
    }
    node.accounts = node.accountList.length;
    for (const c of node.children) this.normalize(c);
  }

}

export type {
  OrgNode,
  OrgNodeType,
  OrgAccount,
  CorpDirectoryUser,
  CorpDirRole,
  OrgAccessMode,
  OrgScopeGrant
};
