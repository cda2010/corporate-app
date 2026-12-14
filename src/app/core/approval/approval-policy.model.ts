/**
 * Policy d’approbation corporate — override par client / entité, en mémoire pour la session.
 * Aligné sur le modèle payment-2 : product → profiles (NO_APPROVAL | L1 | L1_L2).
 */

export type ApprovalProfileCode = 'NO_APPROVAL' | 'L1_CHECKER' | 'L1_L2';

export type ApprovalAssigneeScope = 'ENTITY' | 'TENANT';

export interface ApprovalAssignee {
  type: 'ROLE';
  value: 'CHECKER' | 'ADMIN' | 'MAKER';
  scope: ApprovalAssigneeScope;
}

export interface ApprovalRuleWhen {
  /** totalAmount <= */
  totalAmountLte?: number;
  /** lineCount <= */
  lineCountLte?: number;
  /** max line amount <= */
  maxLineAmountLte?: number;
  /** catch-all */
  else?: boolean;
}

export interface ApprovalRule {
  id: string;
  label: string;
  when: ApprovalRuleWhen;
  profile: ApprovalProfileCode;
}

export interface EntityApprovalPolicy {
  /** Identifiant nœud org (holding ou LEGAL_ENTITY) */
  entityId: string;
  productCode: string;
  enabled: boolean;
  /** Si false, on hérite du parent / défaut produit */
  override: boolean;
  rules: ApprovalRule[];
  assignees: {
    L1: ApprovalAssignee;
    L2: ApprovalAssignee;
  };
  updatedAt: string;
}

export interface ApprovalResolveContext {
  productCode: string;
  /** Entité du compte débité */
  entityId: string;
  /** Racine holding (tenant) */
  tenantId: string;
  /** Chaîne entity → … → tenant (entity d’abord) */
  ancestorIds: string[];
  totalAmount: number;
  lineCount: number;
  maxLineAmount: number;
  currency: string;
}

export interface ApprovalResolveResult {
  profile: ApprovalProfileCode;
  levelsRequired: number;
  policyEntityId: string | null;
  policySource: 'ENTITY' | 'TENANT' | 'PRODUCT_DEFAULT';
  matchedRuleId: string | null;
  matchedRuleLabel: string | null;
  requiresApproval: boolean;
  assignees: EntityApprovalPolicy['assignees'];
}

export interface PendingApprovalItem {
  id: string;
  productCode: string;
  type: string;
  label: string;
  amount: number;
  currency: string;
  maker: string;
  createdAt: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  entityId: string;
  tenantId: string;
  profile: ApprovalProfileCode;
  levelsRequired: number;
  currentLevel: number;
  lineCount: number;
  policySource: ApprovalResolveResult['policySource'];
  batchId?: string;
}

export function emptyAssignees(): EntityApprovalPolicy['assignees'] {
  return {
    L1: { type: 'ROLE', value: 'CHECKER', scope: 'ENTITY' },
    L2: { type: 'ROLE', value: 'ADMIN', scope: 'TENANT' }
  };
}

export function levelsForProfile(profile: ApprovalProfileCode): number {
  if (profile === 'NO_APPROVAL') return 0;
  if (profile === 'L1_CHECKER') return 1;
  return 2;
}

export function ruleMatches(
  rule: ApprovalRule,
  ctx: Pick<ApprovalResolveContext, 'totalAmount' | 'lineCount' | 'maxLineAmount'>
): boolean {
  const w = rule.when ?? {};
  if (w.else) return true;
  if (w.totalAmountLte != null && ctx.totalAmount > w.totalAmountLte) return false;
  if (w.lineCountLte != null && ctx.lineCount > w.lineCountLte) return false;
  if (w.maxLineAmountLte != null && ctx.maxLineAmount > w.maxLineAmountLte) return false;
  // Au moins une contrainte numérique, sinon ignore (règle vide)
  return (
    w.totalAmountLte != null || w.lineCountLte != null || w.maxLineAmountLte != null
  );
}

export function pickProfileFromRules(
  rules: ApprovalRule[],
  ctx: Pick<ApprovalResolveContext, 'totalAmount' | 'lineCount' | 'maxLineAmount'>
): { profile: ApprovalProfileCode; rule: ApprovalRule | null } {
  const ordered = [...rules];
  // else en dernier
  ordered.sort((a, b) => Number(!!a.when?.else) - Number(!!b.when?.else));
  for (const r of ordered) {
    if (ruleMatches(r, ctx)) {
      return { profile: r.profile, rule: r };
    }
  }
  return { profile: 'L1_CHECKER', rule: null };
}

export function emptyPolicy(
  entityId: string,
  productCode = 'PAIEMENT_EN_MASSE'
): EntityApprovalPolicy {
  return {
    entityId,
    productCode,
    enabled: true,
    override: false,
    rules: [],
    assignees: emptyAssignees(),
    updatedAt: new Date().toISOString()
  };
}
