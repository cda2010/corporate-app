import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Payment2ApiClient, type ApprovalPolicyDto } from '../api/payment2-api.client';
import { findNode, type OrgNode } from '../org/org-tree.model';
import { OrgTreeService } from '../org/org-tree.service';
import {
  emptyAssignees,
  emptyPolicy,
  levelsForProfile,
  pickProfileFromRules,
  type ApprovalAssignee,
  type ApprovalProfileCode,
  type ApprovalResolveContext,
  type ApprovalResolveResult,
  type EntityApprovalPolicy,
  type PendingApprovalItem
} from './approval-policy.model';

@Injectable({ providedIn: 'root' })
export class ApprovalPolicyService {
  private readonly org = inject(OrgTreeService);
  private readonly api = inject(Payment2ApiClient);

  private readonly policiesSignal = signal<EntityApprovalPolicy[]>([]);
  private readonly pendingSignal = signal<PendingApprovalItem[]>([]);

  readonly policies = this.policiesSignal.asReadonly();
  readonly pending = this.pendingSignal.asReadonly();
  readonly pendingCount = computed(
    () => this.pendingSignal().filter((p) => p.status === 'PENDING').length
  );

  constructor() {
    void this.reload();
  }

  /** Policy stockée pour un nœud, ou un formulaire vide s'il n'en a pas. */
  getPolicy(entityId: string, productCode = 'PAIEMENT_EN_MASSE'): EntityApprovalPolicy {
    const found = this.policiesSignal().find(
      (p) => p.entityId === entityId && p.productCode === productCode
    );
    return found ? structuredClone(found) : emptyPolicy(entityId, productCode);
  }

  /** Met le brouillon en mémoire pour le simulateur, sans écrire en base. */
  stage(policy: EntityApprovalPolicy): void {
    this.upsert(structuredClone(policy));
  }

  async savePolicy(policy: EntityApprovalPolicy): Promise<void> {
    const orgNodeId = this.org.uuidForCode(policy.entityId);
    if (!orgNodeId) {
      throw new Error('Nœud Identity introuvable.');
    }
    const saved = await firstValueFrom(
      this.api.saveApprovalPolicy(orgNodeId, {
        productCode: policy.productCode,
        enabled: policy.enabled,
        override: policy.override,
        rules: policy.rules.map((rule, position) => ({
          code: rule.id,
          label: rule.label,
          position,
          totalAmountLte: rule.when.else ? null : (rule.when.totalAmountLte ?? null),
          lineCountLte: rule.when.else ? null : (rule.when.lineCountLte ?? null),
          maxLineAmountLte: rule.when.else ? null : (rule.when.maxLineAmountLte ?? null),
          elseRule: !!rule.when.else,
          profile: rule.profile
        })),
        assignees: (['L1', 'L2'] as const).map((level) => ({
          level,
          type: policy.assignees[level].type,
          value: policy.assignees[level].value,
          scope: policy.assignees[level].scope
        }))
      })
    );
    this.upsert(fromDto(saved));
  }

  async reload(): Promise<void> {
    const rows = await firstValueFrom(this.api.listApprovalPolicies());
    this.policiesSignal.set(rows.map(fromDto));
  }

  /**
   * Cascade : première policy `override:true` sur la chaîne entity → parents.
   * Sans politique chargée, un checker est exigé.
   */
  resolve(ctx: ApprovalResolveContext): ApprovalResolveResult {
    const chain = ctx.ancestorIds.length
      ? ctx.ancestorIds
      : this.ancestorChain(ctx.entityId);

    for (const id of chain) {
      const pol = this.policiesSignal().find(
        (p) =>
          p.entityId === id &&
          p.productCode === ctx.productCode &&
          p.enabled &&
          p.override
      );
      if (pol) {
        const { profile, rule } = pickProfileFromRules(pol.rules, ctx);
        return {
          profile,
          levelsRequired: levelsForProfile(profile),
          policyEntityId: pol.entityId,
          policySource: id === ctx.tenantId ? 'TENANT' : 'ENTITY',
          matchedRuleId: rule?.id ?? null,
          matchedRuleLabel: rule?.label ?? null,
          requiresApproval: levelsForProfile(profile) > 0,
          assignees: pol.assignees
        };
      }
    }

    return {
      profile: 'L1_CHECKER',
      levelsRequired: 1,
      policyEntityId: null,
      policySource: 'PRODUCT_DEFAULT',
      matchedRuleId: null,
      matchedRuleLabel: null,
      requiresApproval: true,
      assignees: emptyAssignees()
    };
  }

  ancestorChain(entityId: string): string[] {
    const root = this.org.tree();
    const path: string[] = [];
    const walk = (node: OrgNode, trail: string[]): boolean => {
      const next = [...trail, node.id];
      if (node.id === entityId) {
        path.push(...next);
        return true;
      }
      for (const c of node.children ?? []) {
        if (walk(c, next)) return true;
      }
      return false;
    };
    walk(root, []);
    return path.reverse();
  }

  tenantId(): string {
    return this.org.tree().id;
  }

  enqueue(item: Omit<PendingApprovalItem, 'status' | 'currentLevel'> & { status?: PendingApprovalItem['status'] }): PendingApprovalItem {
    const row: PendingApprovalItem = {
      ...item,
      status: item.status ?? 'PENDING',
      currentLevel: item.levelsRequired > 0 ? 1 : 0
    };
    const next = [row, ...this.pendingSignal()].slice(0, 50);
    this.pendingSignal.set(next);
    return row;
  }

  decide(id: string, status: 'APPROVED' | 'REJECTED'): PendingApprovalItem | null {
    let updated: PendingApprovalItem | null = null;
    const list = this.pendingSignal().map((p) => {
      if (p.id !== id || p.status !== 'PENDING') return p;
      if (status === 'REJECTED') {
        updated = { ...p, status: 'REJECTED' };
        return updated;
      }
      if (p.currentLevel >= p.levelsRequired) {
        updated = { ...p, status: 'APPROVED', currentLevel: p.levelsRequired };
      } else {
        updated = { ...p, currentLevel: p.currentLevel + 1, status: 'PENDING' };
      }
      return updated;
    });
    this.pendingSignal.set(list);
    return updated;
  }

  previewLabel(result: ApprovalResolveResult): string {
    if (!result.requiresApproval) {
      return `Exécution directe (${result.matchedRuleLabel ?? result.profile})`;
    }
    const src =
      result.policySource === 'ENTITY'
        ? `entité ${result.policyEntityId}`
        : result.policySource === 'TENANT'
          ? 'holding'
          : 'sans politique chargée';
    return `${result.levelsRequired} niveau${result.levelsRequired > 1 ? 'x' : ''} — ${result.matchedRuleLabel ?? result.profile} (${src})`;
  }

  entityName(id: string): string {
    return findNode(this.org.tree(), id)?.name ?? id;
  }

  private upsert(policy: EntityApprovalPolicy): void {
    const next = structuredClone(policy);
    next.updatedAt = new Date().toISOString();
    const list = this.policiesSignal().filter(
      (p) => !(p.entityId === next.entityId && p.productCode === next.productCode)
    );
    list.push(next);
    this.policiesSignal.set(list);
  }
}

function fromDto(dto: ApprovalPolicyDto): EntityApprovalPolicy {
  const assignees = emptyAssignees();
  for (const row of dto.assignees ?? []) {
    if (row.level !== 'L1' && row.level !== 'L2') continue;
    assignees[row.level] = {
      type: 'ROLE',
      value: (row.value === 'ADMIN' || row.value === 'MAKER' ? row.value : 'CHECKER') as ApprovalAssignee['value'],
      scope: row.scope === 'TENANT' ? 'TENANT' : 'ENTITY'
    };
  }
  return {
    entityId: dto.orgCode,
    productCode: dto.productCode,
    enabled: dto.enabled,
    override: dto.override,
    rules: (dto.rules ?? []).map((rule) => ({
      id: rule.code,
      label: rule.label,
      profile: rule.profile as ApprovalProfileCode,
      when: rule.elseRule
        ? { else: true }
        : {
            totalAmountLte: rule.totalAmountLte ?? undefined,
            lineCountLte: rule.lineCountLte ?? undefined,
            maxLineAmountLte: rule.maxLineAmountLte ?? undefined
          }
    })),
    assignees,
    updatedAt: dto.updatedAt
  };
}
