/** Contrat Product Gateway `/api/v1/gateway` — aligné payment-2 / mobile. */

import type {
  IntegrationScreen,
  IntegrationScreenAction,
  IntegrationScreenType,
  StartProductRequest
} from '@payment2/gateway-core';

export type {
  IntegrationScreen,
  IntegrationScreenAction,
  IntegrationScreenType,
  StartProductRequest
};

export { screenPaymentId, screenStatus, isResumableStatus } from '@payment2/gateway-core';

export interface GatewayCatalogItem {
  id: string;
  label: string;
  sub?: string | null;
  icon?: string | null;
  value?: string | null;
  meta?: Record<string, unknown> | null;
}

export interface GatewayCatalogSection {
  id: string;
  displayKind: string;
  dataSource?: string | null;
  title?: string | null;
  bindsTo?: string | null;
  searchable?: boolean;
  pageable?: boolean;
  hasMore?: boolean;
  loading?: boolean;
  selectedId?: string | null;
  items: GatewayCatalogItem[];
}

export interface GatewayCatalogLayout {
  version: number;
  productCode: string;
  journeyCode?: string | null;
  channel?: string | null;
  sections: GatewayCatalogSection[];
}

export interface GatewayBiller {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  logoUrl?: string | null;
  actif: boolean;
  defaultCurrency?: string | null;
  ordreAffichage?: number | null;
  categoryCode?: string | null;
  categoryLabel?: string | null;
  productCount?: number;
  providerCode?: string | null;
}

export interface GatewayBillerCategory {
  code: string;
  label: string;
  sortOrder: number;
  billerCount: number;
}

export interface GatewayBillerPage {
  items: GatewayBiller[];
  page: number;
  size: number;
  total: number;
  hasMore: boolean;
}

export interface GatewayBillerProduct {
  id?: string;
  billerCode?: string;
  code: string;
  name: string;
  actif?: boolean;
  lookupMode?: string | null;
  amountPolicy?: string | null;
  minAmount?: number | null;
  maxAmount?: number | null;
  journeyCode?: string | null;
  ordreAffichage?: number | null;
}

export interface StartBillPaymentRequest {
  currency?: string;
  customerReference?: string;
  billerCode: string;
  productCode: string;
  subscriberReference?: string;
  billReference?: string;
  amount?: number;
  idempotencyKey?: string;
  channel?: string;
  accessChannel?: string;
  audience?: string;
  productAudience?: string;
  payProvider?: string;
  phoneNumber?: string;
  [key: string]: unknown;
}

export interface GatewayTransferDestination {
  code: string;
  name?: string | null;
  participantKind?: string | null;
  canEmit?: boolean | null;
  canReceive?: boolean | null;
  minAmount?: number | null;
  maxAmount?: number | null;
  ordreAffichage?: number | null;
  providerId?: string | null;
}

