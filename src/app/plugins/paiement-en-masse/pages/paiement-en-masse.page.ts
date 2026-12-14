import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApprovalPolicyService } from '../../../core/approval/approval-policy.service';
import { flattenOrg, type OrgNode } from '../../../core/org/org-tree.model';
import { OrgTreeService } from '../../../core/org/org-tree.service';
import { formatAmount } from '../../../shared/format';
import { ProductStartComponent } from '../../../shared/product-start.component';
import type { StartProductRequest } from '../../../shared/models/gateway.models';
import {
  PAIEMENT_EN_MASSE_FALLBACK_NAME,
  PAIEMENT_EN_MASSE_PRODUCT_CODE
} from '../product';

export interface BulkLine {
  row: number;
  name: string;
  account: string;
  amount: number;
  motif: string;
  ok: boolean;
  error?: string;
}

interface DebitOption {
  id: string;
  label: string;
  balance: number;
  currency: string;
  entityId: string;
  entityName: string;
}

const SAMPLE_CSV = `nom;compte;montant;motif
Aminata Traoré;BF12 CORI 0001 0001 0001 0099;250000;Salaire mars
Ibrahim Ouédraogo;BF12 CORI 0001 0001 0001 0088;180000;Salaire mars
Fatou Diallo;ML12 CORI 0002 0001 0001 0077;210000;Salaire mars
`;

function parseAmount(raw: string): number {
  const cleaned = raw.replace(/\s/g, '').replace(',', '.').replace(/[^\d.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

function parseCsv(text: string): BulkLine[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return [];

  const sep = lines[0].includes(';') ? ';' : ',';
  const header = lines[0].toLowerCase();
  const hasHeader =
    header.includes('nom') ||
    header.includes('name') ||
    header.includes('compte') ||
    header.includes('montant');
  const dataRows = hasHeader ? lines.slice(1) : lines;

  return dataRows.map((line, i) => {
    const parts = line.split(sep).map((p) => p.trim().replace(/^"|"$/g, ''));
    const name = parts[0] ?? '';
    const account = parts[1] ?? '';
    const amount = parseAmount(parts[2] ?? '');
    const motif = parts[3] ?? '';
    const row = i + (hasHeader ? 2 : 1);
    let error: string | undefined;
    if (!name) error = 'Nom manquant';
    else if (!account) error = 'Compte / IBAN manquant';
    else if (!Number.isFinite(amount) || amount <= 0) error = 'Montant invalide';
    return {
      row,
      name,
      account,
      amount: Number.isFinite(amount) ? amount : 0,
      motif,
      ok: !error,
      error
    };
  });
}

function listDebitAccounts(root: OrgNode): DebitOption[] {
  const out: DebitOption[] = [];
  for (const { node } of flattenOrg(root)) {
    for (const a of node.accountList ?? []) {
      out.push({
        id: a.id,
        label: `${a.label} · ${a.id}`,
        balance: a.balance ?? 0,
        currency: a.currency || 'XOF',
        entityId: node.id,
        entityName: node.name
      });
    }
  }
  return out;
}

/**
 * Plugin PAIEMENT_EN_MASSE — import CSV, validation, soumission (démo locale + code produit payment-2).
 */
@Component({
  selector: 'corp-paiement-en-masse',
  standalone: true,
  imports: [FormsModule, RouterLink, ProductStartComponent],
  template: `
    <div class="page">
      <div class="corp-toolbar">
        <div>
          <a class="back" routerLink="/app/services">← Services</a>
          <div class="title">{{ name }}</div>
          <div class="sub">
            Produit <code>{{ productCode }}</code> · import CSV · débit sur un compte du périmètre
          </div>
        </div>
        <div class="corp-toolbar-acts">
          <button type="button" class="corp-btn ghost" (click)="loadSample()">Exemple CSV</button>
        </div>
      </div>

      <div class="kpis">
        <div class="kpi">
          <span>Lignes</span>
          <strong>{{ lines().length }}</strong>
        </div>
        <div class="kpi">
          <span>Valides</span>
          <strong>{{ validCount() }}</strong>
        </div>
        <div class="kpi">
          <span>Total</span>
          <strong>{{ fmt(total(), currency()) }}</strong>
        </div>
        <div class="kpi">
          <span>Statut</span>
          <strong>{{ statusLabel() }}</strong>
        </div>
      </div>

      <div class="grid">
        <section class="card">
          <div class="card-head">
            <div>
              <div class="h">1. Compte à débiter</div>
              <div class="s">Comptes de la holding et des filiales</div>
            </div>
          </div>
          @if (!debitOptions().length) {
            <div class="empty">
              Aucun compte — définissez-en dans
              <a routerLink="/app/admin/org">Arborescence</a>.
            </div>
          } @else {
            <label class="corp-field">
              <span>Compte source</span>
              <div class="corp-control">
                <select [(ngModel)]="debitAccountId">
                  @for (a of debitOptions(); track a.id) {
                    <option [value]="a.id">
                      {{ a.entityName }} — {{ a.label }} ({{ fmt(a.balance, a.currency) }})
                    </option>
                  }
                </select>
              </div>
            </label>
          }

          <div class="card-head mid">
            <div>
              <div class="h">2. Fichier ou liste</div>
              <div class="s">Colonnes : nom ; compte ; montant ; motif</div>
            </div>
          </div>
          <label class="corp-field">
            <span>Justificatif / fichier CSV</span>
            <div class="corp-upload" (click)="fileInput.click()">
              <div class="corp-upload-icon"><i class="pi pi-upload"></i></div>
              <div>
                <strong>Déposer un fichier CSV</strong>
                <div class="corp-hint">Ou coller les lignes ci-dessous · nom ; compte ; montant ; motif</div>
              </div>
              <button type="button" class="corp-btn ghost sm" (click)="$event.stopPropagation(); fileInput.click()">
                Parcourir
              </button>
              <input
                #fileInput
                type="file"
                accept=".csv,text/csv,text/plain"
                hidden
                (change)="onFile($event)"
              />
            </div>
          </label>
          <label class="corp-field">
            <span>Liste des bénéficiaires</span>
            <textarea
              class="corp-textarea"
              [(ngModel)]="csvText"
              rows="8"
              spellcheck="false"
              placeholder="nom;compte;montant;motif"
              (ngModelChange)="reparse()"
            ></textarea>
          </label>
          <div class="form-actions">
            <button type="button" class="corp-btn ghost" (click)="clear()">Effacer</button>
            <button type="button" class="corp-btn primary" (click)="reparse()">Analyser</button>
          </div>
        </section>

        <section class="card">
          <div class="card-head">
            <div>
              <div class="h">3. Aperçu &amp; validation</div>
              <div class="s">Corrigez les lignes en erreur avant envoi</div>
            </div>
          </div>

          @if (!lines().length) {
            <div class="empty">Importez un CSV pour voir les lignes.</div>
          } @else {
            <div class="corp-dt-table bulk-table" style="--cols: 48px minmax(160px,1.4fr) minmax(140px,1.2fr) minmax(100px,0.9fr) minmax(90px,0.8fr)">
              <div class="corp-dt-thead" style="grid-template-columns: var(--cols)">
                <span>#</span>
                <span>Bénéficiaire</span>
                <span>Compte</span>
                <span class="end">Montant</span>
                <span>Statut</span>
              </div>
              @for (l of lines(); track l.row) {
                <div
                  class="corp-dt-row"
                  [class.bad]="!l.ok"
                  style="grid-template-columns: var(--cols)"
                >
                  <span>{{ l.row }}</span>
                  <div>
                    <strong>{{ l.name || '—' }}</strong>
                    @if (l.motif) {
                      <div class="cell-sub">{{ l.motif }}</div>
                    }
                  </div>
                  <span class="mono">{{ l.account || '—' }}</span>
                  <span class="end amt">{{ l.ok ? fmt(l.amount, currency()) : '—' }}</span>
                  <span>
                    @if (l.ok) {
                      <span class="corp-pill ok">OK</span>
                    } @else {
                      <span class="corp-pill danger">{{ l.error }}</span>
                    }
                  </span>
                </div>
              }
            </div>
          }

          @if (submitError()) {
            <div class="corp-alert err">{{ submitError() }}</div>
          }
          @if (policyPreview()) {
            <div class="corp-alert info">Validation : {{ policyPreview() }}</div>
          }
          @if (submitOk()) {
            <div class="corp-alert ok">
              Lot {{ lastBatchId() }} —
              {{ lastOutcome() }}
              @if (needsApproval()) {
                · voir
                <a routerLink="/app/approvals">Approbations</a>
              }
            </div>
          }

          @if (productBody(); as body) {
            @for (id of [lastBatchId()]; track id) {
              <corp-product-start
                title="Paiement en masse"
                subtitle="Lot envoyé au produit PAIEMENT_EN_MASSE."
                productCode="PAIEMENT_EN_MASSE"
                [startBody]="body"
                [autoStart]="true"
                cta="Renvoyer le lot"
              />
            }
          }

          <div class="form-actions">
            <button
              type="button"
              class="corp-btn primary"
              [disabled]="!canSubmit()"
              (click)="submit()"
            >
              {{ needsApproval() ? 'Soumettre pour validation' : 'Exécuter le lot' }}
            </button>
          </div>

          @if (history().length) {
            <div class="hist">
              <div class="h">Lots récents</div>
              @for (h of history(); track h.id) {
                <div class="hist-row">
                  <strong>{{ h.id }}</strong>
                  <span>{{ h.lines }} lignes · {{ fmt(h.total, h.currency) }}</span>
                  <small>{{ h.at }}</small>
                </div>
              }
            </div>
          }
        </section>
      </div>
    </div>
  `,
  styles: `
    .page { padding: 24px 28px 40px; }
    .back {
      display: inline-block; font-size: 12.5px; font-weight: 700;
      color: var(--cm-cyan-dark); text-decoration: none; margin-bottom: 4px;
    }
    .sub code {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px; background: var(--cm-canvas); padding: 2px 6px; border-radius: 6px;
    }
    .kpis {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 10px; margin-bottom: 14px;
    }
    .kpi {
      background: #fff; border: 1px solid var(--cm-line); border-radius: 14px; padding: 14px 16px;
    }
    .kpi span {
      display: block; font-size: 10.5px; font-weight: 800; letter-spacing: 0.06em;
      text-transform: uppercase; color: var(--cm-label);
    }
    .kpi strong { display: block; margin-top: 6px; font-size: 17px; font-weight: 800; }
    .grid {
      display: grid; grid-template-columns: 1fr 1.15fr; gap: 14px; align-items: start;
    }
    @media (max-width: 1100px) { .grid { grid-template-columns: 1fr; } }
    .card {
      background: #fff; border: 1px solid var(--cm-line); border-radius: 16px; padding: 18px;
    }
    .card-head { margin-bottom: 12px; }
    .card-head.mid { margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--cm-line-soft); }
    .h { font-size: 14.5px; font-weight: 800; }
    .s { font-size: 12px; font-weight: 600; color: var(--cm-label); margin-top: 2px; }
    .corp-textarea {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      font-weight: 500;
      line-height: 1.45;
      min-height: 160px;
    }
    .form-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
    .empty {
      padding: 22px 8px; text-align: center; color: var(--cm-label);
      font-size: 13px; font-weight: 600;
    }
    .empty a { color: var(--cm-cyan-dark); font-weight: 800; }
    .bulk-table {
      max-height: 420px; overflow: auto; border: 1px solid var(--cm-line);
      border-radius: 12px;
    }
    .bulk-table .corp-dt-row.bad { background: #fff8f8; }
    .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11.5px; word-break: break-all;
    }
    .corp-alert { margin-top: 12px; }
    .corp-alert a { color: inherit; font-weight: 800; }
    .hist { margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--cm-line-soft); }
    .hist-row {
      display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: baseline;
      padding: 8px 0; border-bottom: 1px solid #f3f7fa; font-size: 12.5px; font-weight: 600;
    }
    .hist-row small { color: var(--cm-label); margin-left: auto; }
  `
})
export class PaiementEnMassePage {
  readonly org = inject(OrgTreeService);
  readonly policies = inject(ApprovalPolicyService);
  readonly productCode = PAIEMENT_EN_MASSE_PRODUCT_CODE;
  readonly name = PAIEMENT_EN_MASSE_FALLBACK_NAME;
  readonly fmt = formatAmount;

  csvText = '';
  debitAccountId = '';

  readonly lines = signal<BulkLine[]>([]);
  readonly submitError = signal<string | null>(null);
  readonly submitOk = signal(false);
  readonly lastBatchId = signal('');
  readonly lastOutcome = signal('');
  readonly history = signal<
    { id: string; lines: number; total: number; currency: string; at: string }[]
  >([]);
  readonly productBody = signal<StartProductRequest | null>(null);

  readonly debitOptions = computed(() => {
    const visible = this.org.visibleNodeIds();
    return listDebitAccounts(this.org.tree()).filter((a) => visible.has(a.entityId));
  });

  readonly validCount = computed(() => this.lines().filter((l) => l.ok).length);
  readonly total = computed(() =>
    this.lines()
      .filter((l) => l.ok)
      .reduce((s, l) => s + l.amount, 0)
  );
  readonly maxLine = computed(() => {
    const vals = this.lines()
      .filter((l) => l.ok)
      .map((l) => l.amount);
    return vals.length ? Math.max(...vals) : 0;
  });
  readonly currency = computed(() => {
    const id = this.debitAccountId || this.debitOptions()[0]?.id;
    return this.debitOptions().find((a) => a.id === id)?.currency || 'XOF';
  });
  readonly statusLabel = computed(() => {
    const n = this.lines().length;
    if (!n) return '—';
    const bad = n - this.validCount();
    return bad ? `${bad} erreur${bad > 1 ? 's' : ''}` : 'Prêt';
  });

  readonly resolveResult = computed(() => {
    if (!this.validCount() || !this.debitAccountId) return null;
    const debit = this.debitOptions().find((a) => a.id === this.debitAccountId);
    if (!debit) return null;
    return this.policies.resolve({
      productCode: this.productCode,
      entityId: debit.entityId,
      tenantId: this.org.tree().id,
      ancestorIds: this.policies.ancestorChain(debit.entityId),
      totalAmount: this.total(),
      lineCount: this.validCount(),
      maxLineAmount: this.maxLine(),
      currency: debit.currency
    });
  });

  readonly policyPreview = computed(() => {
    const r = this.resolveResult();
    return r ? this.policies.previewLabel(r) : null;
  });

  readonly needsApproval = computed(() => !!this.resolveResult()?.requiresApproval);

  constructor() {
    const opts = this.debitOptions();
    if (opts.length) this.debitAccountId = opts[0].id;
  }

  canSubmit(): boolean {
    return !!this.debitAccountId && this.validCount() > 0 && this.validCount() === this.lines().length;
  }

  loadSample(): void {
    this.csvText = SAMPLE_CSV;
    this.reparse();
  }

  clear(): void {
    this.csvText = '';
    this.lines.set([]);
    this.submitError.set(null);
    this.submitOk.set(false);
    this.productBody.set(null);
  }

  onFile(ev: Event): void {
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      this.csvText = String(reader.result ?? '');
      this.reparse();
    };
    reader.readAsText(file);
  }

  reparse(): void {
    this.submitError.set(null);
    this.submitOk.set(false);
    this.productBody.set(null);
    this.lines.set(parseCsv(this.csvText));
  }

  submit(): void {
    this.submitError.set(null);
    this.submitOk.set(false);
    if (!this.canSubmit()) {
      this.submitError.set('Corrigez toutes les lignes et choisissez un compte.');
      return;
    }
    const debit = this.debitOptions().find((a) => a.id === this.debitAccountId);
    if (!debit) {
      this.submitError.set('Compte source introuvable.');
      return;
    }
    if (this.total() > debit.balance) {
      this.submitError.set(
        `Solde insuffisant (${formatAmount(debit.balance, debit.currency)} disponible).`
      );
      return;
    }

    const resolved = this.policies.resolve({
      productCode: this.productCode,
      entityId: debit.entityId,
      tenantId: this.org.tree().id,
      ancestorIds: this.policies.ancestorChain(debit.entityId),
      totalAmount: this.total(),
      lineCount: this.validCount(),
      maxLineAmount: this.maxLine(),
      currency: debit.currency
    });

    const id = `PEM-${Date.now().toString(36).toUpperCase()}`;
    const row = {
      id,
      lines: this.validCount(),
      total: this.total(),
      currency: debit.currency,
      at: new Date().toLocaleString('fr-FR')
    };
    this.history.update((h) => [row, ...h].slice(0, 20));
    this.lastBatchId.set(id);

    this.lastOutcome.set(
      resolved.requiresApproval
        ? `transmis au produit — validation selon ${this.policies.previewLabel(resolved)}`
        : `transmis au produit — ${resolved.matchedRuleLabel ?? 'sans validation'}`
    );
    this.productBody.set({
      amount: this.total(),
      currency: debit.currency,
      customerReference: id,
      entityId: debit.entityId,
      orgNodeId: this.org.uuidForCode(debit.entityId),
      debitAccountId: debit.id,
      lineCount: this.validCount(),
      maxLineAmount: this.maxLine(),
      lines: this.lines()
        .filter((l) => l.ok)
        .map((l) => ({
          name: l.name,
          account: l.account,
          amount: l.amount,
          motif: l.motif
        }))
    });
    this.submitOk.set(true);
  }
}
