import { Injectable, Injector, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { OrgTreeService } from '../org/org-tree.service';
import type {
  GatewayBiller,
  GatewayBillerCategory,
  GatewayBillerPage,
  GatewayBillerProduct,
  GatewayCatalogLayout,
  GatewayTransferDestination,
  IntegrationScreen,
  StartBillPaymentRequest,
  StartProductRequest
} from '../../shared/models/gateway.models';

export interface TxRow {
  id: string;
  label: string;
  amount: number;
  currency: string;
  status: string;
  at: string;
  product?: string;
  /** Entité org (filtre avancé / multi-entité). */
  entityId?: string;
  /** Canal d’origine (WEB, MOBILE, QR, TPE, …). */
  channel?: string;
}

export interface Beneficiary {
  id: string;
  label: string;
  provider: string;
  accountOrPhone: string;
  phone?: string;
  accountNumber?: string;
  status: 'ACTIVE' | 'PENDING';
}

export interface ScheduleRow {
  id: string;
  label: string;
  amount: number;
  frequency: string;
  nextRun: string;
  status: 'ACTIVE' | 'PAUSED';
}

export interface MarketOffer {
  id: string;
  title: string;
  merchant: string;
  category: string;
  price: number;
}

export interface ApprovalRow {
  id: string;
  type: string;
  label: string;
  amount: number;
  maker: string;
  createdAt: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
}

/** Inbox gateway — `GET /gateway/approvals/inbox`. */
export interface GatewayApprovalInboxItem {
  stepInstanceId: string;
  approvalInstanceId: string;
  paymentId: string;
  profileCode: string;
  levelNumber: number;
  requiredApprovals: number;
  collectedApprovals: number;
  candidateGroups: string;
  initiatedBy: string;
  amount: number | null;
  currency: string | null;
  paymentStatus: string;
  createdAt: string;
}

/** Détail circuit — `GET /gateway/approvals/by-payment/{id}`. */
export interface GatewayApprovalDetail {
  approvalInstanceId: string;
  paymentId: string;
  profileCode: string;
  policyCode?: string;
  strategy?: string;
  status: string;
  currentLevel?: number | null;
  totalLevels: number;
  initiatedBy: string;
  createdAt: string;
  completedAt?: string | null;
  amount?: number | null;
  currency?: string | null;
  paymentStatus?: string;
  rejectionComment?: string | null;
}

/** DTOs Identity API (`/api/v1/identity`). */
export interface IdentityPartyDto {
  id: string;
  tenantId: string;
  code: string;
  kind: string;
  displayName: string;
  phone?: string | null;
  email?: string | null;
  externalRef?: string | null;
  active: boolean;
}

export interface IdentityOrgNodeDto {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  type: string;
  parentId?: string | null;
  active: boolean;
  children?: IdentityOrgNodeDto[];
}

/** Alias de comptes (payment-alias `/api/v1/aliases`). */
export interface IdentityAliasDto {
  id: string;
  tenantId: string;
  aliasCode: string;
  label: string;
  aliasType: string;
  externalRef: string;
  currency: string;
  ownerKind: 'ORG' | 'PARTY' | 'UNITE';
  ownerId: string;
  providerCode?: string | null;
  active: boolean;
}

/** Offre résolue (payment-identity `…/offer`). */
export interface IdentityOfferDto {
  ownerKind: 'PARTY' | 'UNITE';
  ownerId: string;
  ownerCode?: string | null;
  date: string;
  profils: { id: string; code: string; libelle: string }[];
  services: { serviceCode: string; libelle?: string | null; active?: boolean | null }[];
  grilles: {
    produitCode: string;
    grilleCode: string;
    canalCode?: string | null;
    devise?: string | null;
  }[];
}

export interface IdentityUserDto {
  id: string;
  tenantId: string;
  username: string;
  partyId: string;
  audience: string;
  role: string;
  enabled: boolean;
  lastLoginAt?: string | null;
}

export interface IdentityMembershipDto {
  id: string;
  userId: string;
  orgNodeId: string;
  scope: 'DIRECT' | 'DESCENDANTS' | 'SUBTREE';
  active: boolean;
}

export interface IdentityBundle {
  tree: IdentityOrgNodeDto[];
  aliases: IdentityAliasDto[];
  parties: IdentityPartyDto[];
  users: IdentityUserDto[];
  memberships: IdentityMembershipDto[];
}

function daysAgo(n: number, hour = 10): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 15, 0, 0);
  return d.toISOString();
}

const DEMO_TX: TxRow[] = [
  {
    id: 'tx1',
    label: 'Virement fournisseur SONABEL',
    amount: -245000,
    currency: 'XOF',
    status: 'SUCCESS',
    at: daysAgo(2, 10),
    product: 'BILL_PAYMENT',
    entityId: 'BF001',
    channel: 'WEB'
  },
  {
    id: 'tx2',
    label: 'RTGS — Salaires septembre',
    amount: -12500000,
    currency: 'XOF',
    status: 'SUCCESS',
    at: daysAgo(3, 16),
    product: 'RTGS',
    entityId: 'BF001',
    channel: 'WEB'
  },
  {
    id: 'tx3',
    label: 'SWIFT — Import EU',
    amount: -4200000,
    currency: 'XOF',
    status: 'PENDING',
    at: daysAgo(1, 9),
    product: 'SWIFT',
    entityId: 'ML001',
    channel: 'WEB'
  },
  {
    id: 'tx4',
    label: 'Marketplace — Forfait data flotte',
    amount: -180000,
    currency: 'XOF',
    status: 'SUCCESS',
    at: daysAgo(4, 11),
    product: 'MARKETPLACE',
    entityId: 'CI001',
    channel: 'MOBILE'
  },
  {
    id: 'tx5',
    label: 'Encaissement QR — Boutique Ouaga',
    amount: 85000,
    currency: 'XOF',
    status: 'SUCCESS',
    at: daysAgo(0, 8),
    product: 'QR_COLLECT',
    entityId: 'BF001',
    channel: 'QR'
  },
  {
    id: 'tx6',
    label: 'Paiement TPE — Agence Plateau',
    amount: 320000,
    currency: 'XOF',
    status: 'PROCESSING',
    at: daysAgo(5, 14),
    product: 'CARD',
    entityId: 'CI001',
    channel: 'TPE'
  },
  {
    id: 'tx7',
    label: 'Prélèvement assurance — rejeté',
    amount: -95000,
    currency: 'XOF',
    status: 'FAILED',
    at: daysAgo(8, 9),
    product: 'DIRECT_DEBIT',
    entityId: 'ML001',
    channel: 'WEB'
  }
];

const DEMO_BENEF: Beneficiary[] = [
  {
    id: 'b1',
    label: 'SONABEL Facturation',
    provider: 'CORIS_BANK',
    accountOrPhone: 'BF12 CORI 0001 2345',
    status: 'ACTIVE'
  },
  {
    id: 'b2',
    label: 'Orange Business',
    provider: 'ORANGE_MONEY',
    accountOrPhone: '70 00 11 22',
    status: 'ACTIVE'
  },
  {
    id: 'b3',
    label: 'Fournisseur Import SA',
    provider: 'SWIFT',
    accountOrPhone: 'FR76 **** 8899',
    status: 'PENDING'
  }
];

const DEMO_SCHEDULES: ScheduleRow[] = [
  {
    id: 's1',
    label: 'Loyer siège social',
    amount: 850000,
    frequency: 'MONTHLY',
    nextRun: '2026-10-01',
    status: 'ACTIVE'
  },
  {
    id: 's2',
    label: 'Assurance flotte',
    amount: 320000,
    frequency: 'MONTHLY',
    nextRun: '2026-10-05',
    status: 'PAUSED'
  }
];

const DEMO_OFFERS: MarketOffer[] = [
  {
    id: 'off-fleet',
    title: 'Forfait data flotte 50 Go × 20',
    merchant: 'Orange Business',
    category: 'Telecom',
    price: 180000
  },
  {
    id: 'off-fuel',
    title: 'Bon carburant flotte 500 L',
    merchant: 'Total Energies',
    category: 'Mobilité',
    price: 425000
  },
  {
    id: 'off-office',
    title: 'Fournitures bureau Q4',
    merchant: 'Jumia Business',
    category: 'Achats',
    price: 95000
  },
  {
    id: 'off-hotel',
    title: 'Convention hôtel partenaires',
    merchant: 'Azalaï',
    category: 'Voyage',
    price: 750000
  }
];

const DEMO_APPROVALS: ApprovalRow[] = [
  {
    id: 'ap1',
    type: 'RTGS',
    label: 'Salaires octobre — lot A',
    amount: 8500000,
    maker: 'a.traore',
    createdAt: '2026-09-19T08:15:00',
    status: 'PENDING'
  },
  {
    id: 'ap2',
    type: 'SWIFT',
    label: 'Paiement fournisseur EU',
    amount: 2100000,
    maker: 'a.traore',
    createdAt: '2026-09-18T14:40:00',
    status: 'PENDING'
  },
  {
    id: 'ap3',
    type: 'TRANSFER',
    label: 'Avance caisse agence',
    amount: 150000,
    maker: 'm.ouedraogo',
    createdAt: '2026-09-17T11:00:00',
    status: 'APPROVED'
  }
];

export interface ApprovalPolicyDto {
  id: string;
  orgNodeId: string;
  orgCode: string;
  productCode: string;
  enabled: boolean;
  override: boolean;
  rules: {
    code: string;
    label: string;
    position: number;
    totalAmountLte?: number | null;
    lineCountLte?: number | null;
    maxLineAmountLte?: number | null;
    elseRule: boolean;
    profile: string;
  }[];
  assignees: {
    level: 'L1' | 'L2';
    type: string;
    value: string;
    scope: 'ENTITY' | 'TENANT';
  }[];
  updatedAt: string;
}

@Injectable({ providedIn: 'root' })
export class Payment2ApiClient {
  private readonly http = inject(HttpClient);
  private readonly injector = inject(Injector);
  private readonly api = environment.apiBaseUrl;
  private readonly gateway = environment.gatewayBaseUrl;
  private readonly channel = 'WEB';
  private readonly audience = 'CORPORATE';

  getTransactions(page = 0, size = 20): Observable<{ items: TxRow[]; total: number }> {
    return this.http
      .get<unknown>(`${this.gateway}/transactions?page=${page}&size=${size}`)
      .pipe(
        map((raw) => this.mapTxPage(raw)),
        catchError(() => of({ items: DEMO_TX, total: DEMO_TX.length }))
      );
  }

  /** Catalogue produit matérialisé (bénéficiaires + destinations + facturiers). */
  getProductCatalog(
    productCode: string,
    params?: {
      channel?: string;
      category?: string;
      q?: string;
      page?: number;
      size?: number;
    }
  ): Observable<GatewayCatalogLayout> {
    const qs = new URLSearchParams();
    qs.set('channel', params?.channel ?? this.channel);
    if (params?.category) qs.set('category', params.category);
    if (params?.q) qs.set('q', params.q);
    qs.set('page', String(params?.page ?? 0));
    qs.set('size', String(params?.size ?? 30));
    return this.http
      .get<GatewayCatalogLayout>(
        `${this.gateway}/products/${encodeURIComponent(productCode)}/catalog?${qs}`
      )
      .pipe(
        catchError(() =>
          of({
            version: 0,
            productCode,
            journeyCode: null,
            channel: params?.channel ?? this.channel,
            sections: []
          })
        )
      );
  }

  listTransferDestinations(): Observable<GatewayTransferDestination[]> {
    return this.http
      .get<GatewayTransferDestination[]>(`${this.gateway}/transfer-destinations`)
      .pipe(catchError(() => of([] as GatewayTransferDestination[])));
  }

  listBillers(params?: {
    category?: string;
    q?: string;
    page?: number;
    size?: number;
  }): Observable<GatewayBillerPage> {
    const qs = new URLSearchParams();
    if (params?.category) qs.set('category', params.category);
    if (params?.q) qs.set('q', params.q);
    qs.set('page', String(params?.page ?? 0));
    qs.set('size', String(params?.size ?? 30));
    return this.http.get<GatewayBillerPage>(`${this.gateway}/billers?${qs}`).pipe(
      catchError(() =>
        of({ items: [], page: 0, size: params?.size ?? 30, total: 0, hasMore: false })
      )
    );
  }

  listBillerCategories(): Observable<GatewayBillerCategory[]> {
    return this.http
      .get<GatewayBillerCategory[]>(`${this.gateway}/biller-categories`)
      .pipe(catchError(() => of([] as GatewayBillerCategory[])));
  }

  listBillerProducts(billerKey: string): Observable<GatewayBillerProduct[]> {
    return this.http
      .get<GatewayBillerProduct[]>(
        `${this.gateway}/billers/${encodeURIComponent(billerKey)}/products`
      )
      .pipe(catchError(() => of([] as GatewayBillerProduct[])));
  }

  /** Démarre BILL_PAYMENT — `POST /gateway/bill-payment`. */
  startBillPayment(body: StartBillPaymentRequest): Observable<IntegrationScreen> {
    const payload = {
      ...body,
      currency: body.currency || 'XOF',
      channel: body.channel || this.channel,
      accessChannel: body.accessChannel || this.channel,
      audience: body.audience || this.audience,
      productAudience: body.productAudience || this.audience,
      orgNodeId: body['orgNodeId'] || this.orgNodeUuid(body['entityId']),
      idempotencyKey: body.idempotencyKey || crypto.randomUUID()
    };
    return this.http.post<IntegrationScreen>(`${this.gateway}/bill-payment`, payload);
  }

  /**
   * Démarre un produit catalogue — `POST /gateway/products/{code}`.
   * Canal WEB + audience CORPORATE (comme le mobile MOBILE / RETAIL).
   */
  startProduct(
    productCode: string,
    body: StartProductRequest = {}
  ): Observable<IntegrationScreen> {
    const payload = {
      ...body,
      currency: body.currency || 'XOF',
      channel: body.channel || this.channel,
      accessChannel: body.accessChannel || this.channel,
      audience: body.audience || this.audience,
      productAudience: body.productAudience || this.audience,
      orgNodeId: body['orgNodeId'] || this.orgNodeUuid(body['entityId']),
      idempotencyKey: body.idempotencyKey || crypto.randomUUID()
    };
    return this.http.post<IntegrationScreen>(
      `${this.gateway}/products/${encodeURIComponent(productCode)}`,
      payload
    );
  }

  /** UUID du nœud : l'entité du corps, sinon le nœud sélectionné dans l'arbre. */
  private orgNodeUuid(entityCode: unknown): string | undefined {
    const org = this.injector.get(OrgTreeService);
    const code = typeof entityCode === 'string' && entityCode.trim() ? entityCode.trim() : org.selected()?.id;
    return code ? org.uuidForCode(code) : undefined;
  }

  getGatewayPayment(paymentId: string): Observable<IntegrationScreen> {
    return this.http.get<IntegrationScreen>(
      `${this.gateway}/payments/${encodeURIComponent(paymentId)}`
    );
  }

  submitGatewayAction(
    paymentId: string,
    action: string,
    data: Record<string, unknown> = {}
  ): Observable<IntegrationScreen> {
    return this.http.post<IntegrationScreen>(
      `${this.gateway}/payments/${encodeURIComponent(paymentId)}/actions`,
      { action, data }
    );
  }

  getBeneficiaries(): Observable<Beneficiary[]> {
    return this.http.get<unknown>(`${this.api}/transfer-beneficiaries`).pipe(
      map((raw) => this.mapBeneficiaries(raw)),
      catchError(() => of(DEMO_BENEFICIARIES()))
    );
  }

  createBeneficiary(body: {
    label: string;
    phone?: string;
    accountNumber?: string;
    destinationProvider: string;
    icon?: string;
  }): Observable<Beneficiary> {
    return this.http.post<unknown>(`${this.api}/transfer-beneficiaries`, body).pipe(
      map((raw) => this.mapOneBeneficiary(raw, 0))
    );
  }

  deleteBeneficiary(id: string): Observable<void> {
    return this.http.delete<void>(
      `${this.api}/transfer-beneficiaries/${encodeURIComponent(id)}`
    );
  }

  getSchedules(): Observable<ScheduleRow[]> {
    return this.http.get<unknown>(`${this.api}/scheduled-payments`).pipe(
      map((raw) => this.mapSchedules(raw)),
      catchError(() => of([...DEMO_SCHEDULES]))
    );
  }

  getMarketplaceOffers(): Observable<MarketOffer[]> {
    return of([...DEMO_OFFERS]);
  }

  /** @deprecated Préférer `getApprovalInbox` (gateway). */
  getApprovals(): Observable<ApprovalRow[]> {
    return this.getApprovalInbox().pipe(
      map((items) =>
        items.map(
          (i): ApprovalRow => ({
            id: i.paymentId,
            type: i.profileCode || 'GATEWAY',
            label: i.paymentId,
            amount: Number(i.amount ?? 0),
            maker: i.initiatedBy || '—',
            createdAt: i.createdAt,
            status: 'PENDING'
          })
        )
      ),
      catchError(() => of([...DEMO_APPROVALS]))
    );
  }

  /** Boîte de réception validations — JWT validateur. */
  getApprovalInbox(): Observable<GatewayApprovalInboxItem[]> {
    return this.http.get<unknown>(`${this.gateway}/approvals/inbox`).pipe(
      map((raw) => this.mapApprovalInbox(raw)),
      catchError(() => of([] as GatewayApprovalInboxItem[]))
    );
  }

  getApprovalDetail(paymentId: string): Observable<GatewayApprovalDetail | null> {
    return this.http
      .get<GatewayApprovalDetail>(
        `${this.gateway}/approvals/by-payment/${encodeURIComponent(paymentId)}`
      )
      .pipe(catchError(() => of(null)));
  }

  /**
   * APPROVE | REJECT — reprend le parcours (écran IntegrationScreen).
   * `POST /gateway/approvals/{paymentId}/decide`
   */
  decideApproval(
    paymentId: string,
    action: 'APPROVE' | 'REJECT',
    data: Record<string, unknown> = {}
  ): Observable<IntegrationScreen> {
    return this.http.post<IntegrationScreen>(
      `${this.gateway}/approvals/${encodeURIComponent(paymentId)}/decide`,
      { action, data }
    );
  }

  private mapApprovalInbox(raw: unknown): GatewayApprovalInboxItem[] {
    const list = Array.isArray(raw) ? raw : [];
    return list.map((row) => {
      const o = row as Record<string, unknown>;
      return {
        stepInstanceId: String(o['stepInstanceId'] ?? ''),
        approvalInstanceId: String(o['approvalInstanceId'] ?? ''),
        paymentId: String(o['paymentId'] ?? ''),
        profileCode: String(o['profileCode'] ?? ''),
        levelNumber: Number(o['levelNumber'] ?? 0),
        requiredApprovals: Number(o['requiredApprovals'] ?? 1),
        collectedApprovals: Number(o['collectedApprovals'] ?? 0),
        candidateGroups: String(o['candidateGroups'] ?? ''),
        initiatedBy: String(o['initiatedBy'] ?? ''),
        amount: o['amount'] != null ? Number(o['amount']) : null,
        currency: o['currency'] != null ? String(o['currency']) : null,
        paymentStatus: String(o['paymentStatus'] ?? 'WAITING_APPROVAL'),
        createdAt: String(o['createdAt'] ?? new Date().toISOString())
      } satisfies GatewayApprovalInboxItem;
    });
  }

  listApprovalPolicies(tenantId = 'CORIS_DEMO'): Observable<ApprovalPolicyDto[]> {
    const q = `tenantId=${encodeURIComponent(tenantId)}`;
    return this.http
      .get<ApprovalPolicyDto[]>(`${this.api}/identity/approval-policies?${q}`)
      .pipe(catchError(() => of([] as ApprovalPolicyDto[])));
  }

  saveApprovalPolicy(
    orgNodeId: string,
    body: {
      productCode: string;
      enabled: boolean;
      override: boolean;
      rules: ApprovalPolicyDto['rules'];
      assignees: ApprovalPolicyDto['assignees'];
    }
  ): Observable<ApprovalPolicyDto> {
    return this.http.put<ApprovalPolicyDto>(
      `${this.api}/identity/org-nodes/${encodeURIComponent(orgNodeId)}/approval-policy`,
      body
    );
  }

  /** Snapshot Identity (org + users) + alias payment-alias pour le portail. */
  loadIdentityBundle(tenantId = 'CORIS_DEMO'): Observable<IdentityBundle> {
    const q = `tenantId=${encodeURIComponent(tenantId)}`;
    return forkJoin({
      tree: this.http.get<IdentityOrgNodeDto[]>(`${this.api}/identity/org-nodes/tree?${q}`),
      aliases: this.http.get<IdentityAliasDto[]>(`${this.api}/aliases?${q}`),
      parties: this.http.get<IdentityPartyDto[]>(`${this.api}/identity/parties?${q}`),
      users: this.http.get<IdentityUserDto[]>(
        `${this.api}/identity/users?${q}&audience=CORPORATE&includeDisabled=true`
      )
    }).pipe(
      switchMap((base) => {
        if (!base.users.length) {
          return of({ ...base, memberships: [] as IdentityMembershipDto[] });
        }
        return forkJoin(
          base.users.map((u) =>
            this.http
              .get<IdentityMembershipDto[]>(`${this.api}/identity/users/${u.id}/memberships`)
              .pipe(catchError(() => of([] as IdentityMembershipDto[])))
          )
        ).pipe(
          map((lists) => ({
            ...base,
            memberships: lists.flat()
          }))
        );
      })
    );
  }

  createIdentityOrgNode(body: {
    tenantId?: string;
    code: string;
    name: string;
    type: string;
    parentId?: string | null;
  }): Observable<IdentityOrgNodeDto> {
    return this.http.post<IdentityOrgNodeDto>(`${this.api}/identity/org-nodes`, {
      tenantId: body.tenantId ?? 'CORIS_DEMO',
      code: body.code,
      name: body.name,
      type: body.type,
      parentId: body.parentId ?? null
    });
  }

  createIdentityAlias(body: {
    tenantId?: string;
    aliasCode: string;
    label: string;
    aliasType: string;
    externalRef: string;
    currency?: string;
    ownerKind: 'ORG' | 'PARTY' | 'UNITE';
    ownerId: string;
    providerCode?: string;
  }): Observable<IdentityAliasDto> {
    return this.http.post<IdentityAliasDto>(`${this.api}/aliases`, {
      tenantId: body.tenantId ?? 'CORIS_DEMO',
      ...body
    });
  }

  /** Offre résolue d'une party (services + grilles des profils actifs). */
  getPartyOffer(partyId: string, date?: string | null): Observable<IdentityOfferDto> {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    return this.http.get<IdentityOfferDto>(`${this.api}/identity/parties/${partyId}/offer${qs}`);
  }

  /** Offre résolue via l'utilisateur canal Identity. */
  getUserOffer(userId: string, date?: string | null): Observable<IdentityOfferDto> {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    return this.http.get<IdentityOfferDto>(`${this.api}/identity/users/${userId}/offer${qs}`);
  }

  createIdentityParty(body: {
    tenantId?: string;
    code: string;
    kind: string;
    displayName: string;
    phone?: string;
    email?: string;
  }): Observable<IdentityPartyDto> {
    return this.http.post<IdentityPartyDto>(`${this.api}/identity/parties`, {
      tenantId: body.tenantId ?? 'CORIS_DEMO',
      ...body
    });
  }

  updateIdentityParty(
    id: string,
    body: {
      code?: string;
      kind?: string;
      displayName: string;
      phone?: string;
      email?: string;
      active?: boolean;
    }
  ): Observable<IdentityPartyDto> {
    return this.http.put<IdentityPartyDto>(`${this.api}/identity/parties/${encodeURIComponent(id)}`, body);
  }

  createIdentityUser(body: {
    tenantId?: string;
    username: string;
    partyId: string;
    audience: string;
    role: string;
  }): Observable<IdentityUserDto> {
    return this.http.post<IdentityUserDto>(`${this.api}/identity/users`, {
      tenantId: body.tenantId ?? 'CORIS_DEMO',
      ...body
    });
  }

  getIdentityUserByUsername(
    username: string,
    tenantId = 'CORIS_DEMO'
  ): Observable<IdentityUserDto | null> {
    const q = `tenantId=${encodeURIComponent(tenantId)}`;
    return this.http
      .get<IdentityUserDto>(
        `${this.api}/identity/users/by-username/${encodeURIComponent(username)}?${q}`
      )
      .pipe(catchError(() => of(null)));
  }

  updateIdentityUser(
    id: string,
    body: { role?: string; enabled?: boolean; audience?: string }
  ): Observable<IdentityUserDto> {
    return this.http.put<IdentityUserDto>(
      `${this.api}/identity/users/${encodeURIComponent(id)}`,
      body
    );
  }

  deactivateIdentityUser(id: string): Observable<IdentityUserDto> {
    return this.http.delete<IdentityUserDto>(
      `${this.api}/identity/users/${encodeURIComponent(id)}`
    );
  }

  createIdentityMembership(body: {
    userId: string;
    orgNodeId: string;
    scope: string;
  }): Observable<IdentityMembershipDto> {
    return this.http.post<IdentityMembershipDto>(`${this.api}/identity/memberships`, body);
  }

  replaceIdentityMemberships(
    userId: string,
    memberships: { orgNodeId: string; scope: string }[]
  ): Observable<IdentityMembershipDto[]> {
    return this.http.put<IdentityMembershipDto[]>(
      `${this.api}/identity/users/${encodeURIComponent(userId)}/memberships`,
      {
        memberships: memberships.map((m) => ({
          userId,
          orgNodeId: m.orgNodeId,
          scope: m.scope
        }))
      }
    );
  }

  getAccounts(): Observable<
    {
      id: string;
      name: string;
      balance: number;
      currency: string;
      iban: string;
      rail: string;
    }[]
  > {
    return this.http
      .get<IdentityAliasDto[]>(`${this.api}/aliases?tenantId=CORIS_DEMO`)
      .pipe(
        map((aliases) =>
          (aliases || [])
            .filter((a) => a.active !== false && a.ownerKind === 'ORG')
            .map((a) => ({
              id: a.id || a.aliasCode,
              name: a.label || a.aliasCode,
              balance: 0,
              currency: (a.currency || 'XOF').toUpperCase(),
              iban: a.externalRef || a.aliasCode,
              rail: (a.providerCode || 'CORIS_BANK').trim().toUpperCase()
            }))
            // Comptes bancaires d’abord (virement corporate).
            .sort((a, b) => {
              const bank = (r: string) => (r === 'CORIS_BANK' ? 0 : 1);
              return bank(a.rail) - bank(b.rail) || a.name.localeCompare(b.name);
            })
        ),
        catchError(() =>
          of([
            {
              id: 'acc-ops',
              name: 'Compte exploitation',
              balance: 48_250_000,
              currency: 'XOF',
              iban: 'BF42 CORI 0000 0001 2345 6789',
              rail: 'CORIS_BANK'
            },
            {
              id: 'acc-salary',
              name: 'Compte salaires',
              balance: 12_800_000,
              currency: 'XOF',
              iban: 'BF42 CORI 0000 0001 9876 5432',
              rail: 'CORIS_BANK'
            }
          ])
        )
      );
  }

  private mapTxPage(raw: unknown): { items: TxRow[]; total: number } {
    const r = raw as Record<string, unknown>;
    const content = (r['content'] ?? r['items'] ?? r['transactions'] ?? []) as unknown[];
    if (!Array.isArray(content) || !content.length) {
      return { items: DEMO_TX, total: DEMO_TX.length };
    }
    const items = content.map((row, i) => {
      const o = row as Record<string, unknown>;
      return {
        id: String(o['id'] ?? o['paymentId'] ?? `tx-${i}`),
        label: String(o['label'] ?? o['description'] ?? o['productCode'] ?? 'Opération'),
        amount: Number(o['amount'] ?? 0),
        currency: String(o['currency'] ?? 'XOF'),
        status: String(o['status'] ?? 'UNKNOWN'),
        at: String(o['createdAt'] ?? o['valueDate'] ?? new Date().toISOString()),
        product: o['productCode'] ? String(o['productCode']) : undefined,
        entityId: o['entityId'] != null ? String(o['entityId']) : undefined,
        channel: o['channel'] != null ? String(o['channel']) : undefined
      } satisfies TxRow;
    });
    return { items, total: Number(r['totalElements'] ?? items.length) };
  }

  private mapBeneficiaries(raw: unknown): Beneficiary[] {
    const list = Array.isArray(raw)
      ? raw
      : ((raw as Record<string, unknown>)['content'] as unknown[]) ||
        ((raw as Record<string, unknown>)['items'] as unknown[]) ||
        [];
    if (!Array.isArray(list) || !list.length) return DEMO_BENEFICIARIES();
    return list.map((row, i) => this.mapOneBeneficiary(row, i));
  }

  private mapOneBeneficiary(row: unknown, i: number): Beneficiary {
    const o = (row || {}) as Record<string, unknown>;
    const phone = o['phone'] != null ? String(o['phone']) : undefined;
    const accountNumber =
      o['accountNumber'] != null
        ? String(o['accountNumber'])
        : o['iban'] != null
          ? String(o['iban'])
          : undefined;
    const actif = o['actif'];
    const pending =
      String(o['status'] ?? '').toUpperCase() === 'PENDING' ||
      actif === false ||
      actif === 'false';
    return {
      id: String(o['id'] ?? `b-${i}`),
      label: String(o['label'] ?? o['name'] ?? 'Bénéficiaire'),
      provider: String(o['destinationProvider'] ?? o['provider'] ?? '—'),
      accountOrPhone: String(phone || accountNumber || '—'),
      phone,
      accountNumber,
      status: pending ? 'PENDING' : 'ACTIVE'
    };
  }

  private mapSchedules(raw: unknown): ScheduleRow[] {
    const list = Array.isArray(raw)
      ? raw
      : ((raw as Record<string, unknown>)['content'] as unknown[]) || [];
    if (!Array.isArray(list) || !list.length) return [...DEMO_SCHEDULES];
    return list.map((row, i) => {
      const o = row as Record<string, unknown>;
      return {
        id: String(o['id'] ?? `s-${i}`),
        label: String(o['label'] ?? 'Échéance'),
        amount: Number(o['amount'] ?? 0),
        frequency: String(o['frequency'] ?? 'MONTHLY'),
        nextRun: String(o['nextRunAt'] ?? o['nextRun'] ?? ''),
        status: (String(o['status'] ?? 'ACTIVE').toUpperCase() === 'PAUSED'
          ? 'PAUSED'
          : 'ACTIVE') as ScheduleRow['status']
      };
    });
  }
}

function DEMO_BENEFICIARIES(): Beneficiary[] {
  return DEMO_BENEF.map((b) => ({ ...b }));
}
