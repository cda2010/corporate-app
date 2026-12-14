import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { flattenOrg, type OrgNode } from '../../core/org/org-tree.model';
import { OrgTreeService } from '../../core/org/org-tree.service';
import { ApprovalPolicyService } from '../../core/approval/approval-policy.service';
import {
  type ApprovalProfileCode,
  type ApprovalRule,
  type EntityApprovalPolicy
} from '../../core/approval/approval-policy.model';
import { PAIEMENT_EN_MASSE_PRODUCT_CODE } from '../../plugins/paiement-en-masse/product';

const PROFILES: { code: ApprovalProfileCode; label: string }[] = [
  { code: 'NO_APPROVAL', label: 'Aucune (exécution directe)' },
  { code: 'L1_CHECKER', label: '1 niveau — Checker' },
  { code: 'L1_L2', label: '2 niveaux — Checker puis Admin' }
];

/**
 * Admin — règles d’approbation par entité (produit PAIEMENT_EN_MASSE).
 */
@Component({
  selector: 'corp-approval-rules',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="page">
      <div class="corp-toolbar">
        <div>
          <div class="title">Règles d’approbation</div>
          <div class="sub">
            Override par holding / filiale pour
            <code>{{ productCode }}</code>
            · cascade entité → holding
          </div>
        </div>
        <div class="corp-toolbar-acts">
          <button type="button" class="corp-btn ghost" (click)="reload()">Actualiser</button>
        </div>
      </div>

      <div class="grid">
        <section class="corp-panel">
          <div class="corp-panel-head">
            <strong>Périmètre</strong>
            <span class="meta">Sélectionnez le nœud à configurer</span>
          </div>
          <div class="corp-panel-body">
            <div class="tree">
              @for (row of rows(); track row.node.id) {
                <button
                  type="button"
                  class="node"
                  [style.padding-left.px]="12 + row.depth * 18"
                  [class.on]="selectedId() === row.node.id"
                  (click)="select(row.node)"
                >
                  <span class="type" [attr.data-type]="row.node.type">
                    {{ row.node.type === 'GROUP' ? 'GRP' : 'ENT' }}
                  </span>
                  <span class="txt">
                    <strong>{{ row.node.name }}</strong>
                    <small>
                      {{ row.node.id }}
                      @if (hasOverride(row.node.id)) {
                        · override
                      }
                    </small>
                  </span>
                </button>
              }
            </div>
          </div>
        </section>

        <section class="corp-panel">
          <div class="corp-panel-body">
            @if (!draft()) {
              <div class="corp-empty">Choisissez une entité.</div>
            } @else {
              <div class="card-head">
                <div>
                  <div class="h">{{ selectedName() }}</div>
                  <div class="s">{{ selectedId() }} · {{ productCode }}</div>
                </div>
              </div>

              <label class="corp-check">
                <input type="checkbox" [(ngModel)]="draft()!.override" (ngModelChange)="touch()" />
                Activer un override sur ce nœud
              </label>
              <p class="hint">
                Sans override, la cascade remonte au parent / holding / défaut produit.
                Une filiale ne devrait que durcir les règles du holding.
              </p>

              @if (draft()!.override) {
                <div class="rules">
                  <div class="rules-head">
                    <div class="h">Règles (ordre d’évaluation)</div>
                    <button type="button" class="corp-btn ghost xs" (click)="addRule()">+ Règle</button>
                  </div>
                  @for (r of draft()!.rules; track r.id; let i = $index) {
                    <div class="rule">
                      <label class="corp-field">
                        <span>Libellé</span>
                        <div class="corp-control">
                          <input [(ngModel)]="r.label" (ngModelChange)="touch()" />
                        </div>
                      </label>
                      <label class="corp-field">
                        <span>Profil</span>
                        <div class="corp-control">
                          <select [(ngModel)]="r.profile" (ngModelChange)="touch()">
                            @for (p of profiles; track p.code) {
                              <option [value]="p.code">{{ p.label }}</option>
                            }
                          </select>
                        </div>
                      </label>
                      <label class="corp-field">
                        <span>Total ≤</span>
                        <div class="corp-control">
                          <input
                            type="number"
                            [ngModel]="r.when.totalAmountLte ?? ''"
                            (ngModelChange)="setWhen(r, 'totalAmountLte', $event)"
                            [disabled]="!!r.when.else"
                            placeholder="optionnel"
                          />
                        </div>
                      </label>
                      <label class="corp-field">
                        <span>Nb lignes ≤</span>
                        <div class="corp-control">
                          <input
                            type="number"
                            [ngModel]="r.when.lineCountLte ?? ''"
                            (ngModelChange)="setWhen(r, 'lineCountLte', $event)"
                            [disabled]="!!r.when.else"
                            placeholder="optionnel"
                          />
                        </div>
                      </label>
                      <label class="corp-check inline">
                        <input
                          type="checkbox"
                          [(ngModel)]="r.when.else"
                          (ngModelChange)="onElse(r)"
                        />
                        Sinon (catch-all)
                      </label>
                      <button type="button" class="corp-btn danger xs" (click)="removeRule(i)">
                        Suppr.
                      </button>
                    </div>
                  }
                </div>

                <div class="assignees">
                  <div class="h full">Assignations</div>
                  <label class="corp-field">
                    <span>Niveau 1</span>
                    <div class="corp-control">
                      <select [(ngModel)]="draft()!.assignees.L1.value" (ngModelChange)="touch()">
                        <option value="CHECKER">CHECKER</option>
                        <option value="ADMIN">ADMIN</option>
                      </select>
                    </div>
                  </label>
                  <label class="corp-field">
                    <span>Scope L1</span>
                    <div class="corp-control">
                      <select [(ngModel)]="draft()!.assignees.L1.scope" (ngModelChange)="touch()">
                        <option value="ENTITY">ENTITY</option>
                        <option value="TENANT">TENANT</option>
                      </select>
                    </div>
                  </label>
                  <label class="corp-field">
                    <span>Niveau 2</span>
                    <div class="corp-control">
                      <select [(ngModel)]="draft()!.assignees.L2.value" (ngModelChange)="touch()">
                        <option value="ADMIN">ADMIN</option>
                        <option value="CHECKER">CHECKER</option>
                      </select>
                    </div>
                  </label>
                  <label class="corp-field">
                    <span>Scope L2</span>
                    <div class="corp-control">
                      <select [(ngModel)]="draft()!.assignees.L2.scope" (ngModelChange)="touch()">
                        <option value="TENANT">TENANT</option>
                        <option value="ENTITY">ENTITY</option>
                      </select>
                    </div>
                  </label>
                </div>
              }

              @if (saveOk()) {
                <div class="corp-alert ok">Enregistré.</div>
              }
              @if (saveError()) {
                <div class="corp-alert">{{ saveError() }}</div>
              }
              <div class="form-actions">
                <button type="button" class="corp-btn primary" (click)="save()">Enregistrer</button>
              </div>

              <div class="sim">
                <div class="h">Simulateur</div>
                <div class="s">Tester la cascade pour cette entité</div>
                <div class="sim-fields">
                  <label class="corp-field">
                    <span>Total</span>
                    <div class="corp-control">
                      <input type="number" [(ngModel)]="simTotal" />
                    </div>
                  </label>
                  <label class="corp-field">
                    <span>Lignes</span>
                    <div class="corp-control">
                      <input type="number" [(ngModel)]="simLines" />
                    </div>
                  </label>
                  <label class="corp-field">
                    <span>Max ligne</span>
                    <div class="corp-control">
                      <input type="number" [(ngModel)]="simMaxLine" />
                    </div>
                  </label>
                </div>
                <button type="button" class="corp-btn ghost" (click)="simulate()">Résoudre</button>
                @if (simResult()) {
                  <div class="corp-alert ok">{{ simResult() }}</div>
                }
              </div>
            }
          </div>
        </section>
      </div>
    </div>
  `,
  styles: `
    .page { padding: 24px 28px 40px; }
    .sub code {
      font-family: ui-monospace, Menlo, monospace; font-size: 12px;
      background: var(--cm-canvas); padding: 2px 6px; border-radius: 6px;
    }
    .grid {
      display: grid; grid-template-columns: 0.9fr 1.2fr; gap: 14px; align-items: start;
    }
    @media (max-width: 1000px) { .grid { grid-template-columns: 1fr; } }
    .h { font-size: 14.5px; font-weight: 800; }
    .h.full { grid-column: 1 / -1; }
    .s { font-size: 12px; font-weight: 600; color: var(--cm-label); margin-top: 2px; margin-bottom: 12px; }
    .tree { display: flex; flex-direction: column; gap: 4px; }
    .node {
      display: flex; align-items: center; gap: 10px; border: 1px solid transparent;
      border-radius: 12px; background: transparent; font: inherit; cursor: pointer;
      text-align: left; padding: 10px 8px; color: inherit;
    }
    .node.on { background: #f3fbff; border-color: var(--cm-cyan); }
    .type {
      width: 40px; height: 28px; border-radius: 8px; display: grid; place-items: center;
      font-size: 10px; font-weight: 800; background: var(--cm-canvas); flex: none;
    }
    .type[data-type='GROUP'] { background: #e8f4fb; color: #00567f; }
    .type[data-type='LEGAL_ENTITY'] { background: #e3f3ea; color: #0b6e4c; }
    .txt strong { display: block; font-size: 13px; font-weight: 800; }
    .txt small { color: var(--cm-label); font-size: 11.5px; }
    .corp-check { margin-bottom: 8px; }
    .corp-check.inline { margin: 0; align-self: end; }
    .hint { font-size: 12.5px; color: var(--cm-label); font-weight: 600; margin: 0 0 14px; }
    .corp-control input:disabled { background: #f3f7fa; }
    .rules-head {
      display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;
    }
    .rule {
      display: grid; grid-template-columns: 1.2fr 1.2fr 0.8fr 0.7fr auto auto;
      gap: 8px; padding: 10px; border: 1px solid var(--cm-line); border-radius: 12px;
      margin-bottom: 8px; align-items: end;
    }
    @media (max-width: 900px) { .rule { grid-template-columns: 1fr 1fr; } }
    .assignees {
      display: grid; grid-template-columns: 1fr 1fr; gap: 10px;
      margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--cm-line-soft);
    }
    .form-actions { display: flex; justify-content: flex-end; margin-top: 14px; }
    .corp-alert { margin-top: 12px; }
    .sim {
      margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--cm-line-soft);
    }
    .sim-fields {
      display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; margin: 10px 0;
    }
  `
})
export class ApprovalRulesPage {
  readonly org = inject(OrgTreeService);
  readonly policies = inject(ApprovalPolicyService);
  readonly productCode = PAIEMENT_EN_MASSE_PRODUCT_CODE;
  readonly profiles = PROFILES;

  readonly rows = computed(() => flattenOrg(this.org.tree()));
  readonly selectedId = signal<string | null>(null);
  readonly draft = signal<EntityApprovalPolicy | null>(null);
  readonly saveOk = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly simResult = signal<string | null>(null);

  simTotal = 1_000_000;
  simLines = 10;
  simMaxLine = 250_000;

  selectedName = computed(() => {
    const id = this.selectedId();
    if (!id) return '';
    return this.policies.entityName(id);
  });

  hasOverride(entityId: string): boolean {
    const p = this.policies.policies().find(
      (x) => x.entityId === entityId && x.productCode === this.productCode
    );
    return !!p?.override;
  }

  select(node: OrgNode): void {
    this.selectedId.set(node.id);
    this.draft.set(this.policies.getPolicy(node.id, this.productCode));
    this.saveOk.set(false);
    this.saveError.set(null);
    this.simResult.set(null);
  }

  touch(): void {
    this.saveOk.set(false);
    this.draft.update((d) => (d ? { ...d } : d));
  }

  setWhen(rule: ApprovalRule, key: 'totalAmountLte' | 'lineCountLte', raw: string | number): void {
    const n = raw === '' || raw == null ? undefined : Number(raw);
    rule.when = { ...rule.when, else: false, [key]: Number.isFinite(n as number) ? n : undefined };
    this.touch();
  }

  onElse(rule: ApprovalRule): void {
    if (rule.when.else) {
      rule.when = { else: true };
    } else {
      rule.when = { ...rule.when, else: false };
    }
    this.touch();
  }

  addRule(): void {
    const d = this.draft();
    if (!d) return;
    d.rules = [
      ...d.rules.filter((r) => !r.when.else),
      {
        id: `r-${Date.now()}`,
        label: 'Nouvelle règle',
        when: { totalAmountLte: 1_000_000 },
        profile: 'L1_CHECKER'
      },
      ...d.rules.filter((r) => r.when.else)
    ];
    this.touch();
  }

  removeRule(i: number): void {
    const d = this.draft();
    if (!d) return;
    d.rules = d.rules.filter((_, idx) => idx !== i);
    this.touch();
  }

  async save(): Promise<void> {
    const d = this.draft();
    if (!d) return;
    this.saveError.set(null);
    try {
      await this.policies.savePolicy(d);
      this.saveOk.set(true);
    } catch (e) {
      this.saveOk.set(false);
      this.saveError.set(e instanceof Error ? e.message : 'Enregistrement impossible.');
    }
  }

  async reload(): Promise<void> {
    await this.policies.reload();
    const id = this.selectedId();
    if (id) this.draft.set(this.policies.getPolicy(id, this.productCode));
    this.saveOk.set(false);
    this.saveError.set(null);
  }

  simulate(): void {
    const id = this.selectedId();
    if (!id) return;
    const d = this.draft();
    if (d) this.policies.stage(d);
    const result = this.policies.resolve({
      productCode: this.productCode,
      entityId: id,
      tenantId: this.org.tree().id,
      ancestorIds: this.policies.ancestorChain(id),
      totalAmount: this.simTotal,
      lineCount: this.simLines,
      maxLineAmount: this.simMaxLine,
      currency: 'XOF'
    });
    this.simResult.set(this.policies.previewLabel(result));
  }
}
