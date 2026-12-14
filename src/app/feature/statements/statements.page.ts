import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Toast } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { Payment2ApiClient } from '../../core/api/payment2-api.client';
import { CorpDataTableComponent } from '../../shared/corp-data-table.component';
import { formatAmount } from '../../shared/format';
import { ProductStartComponent } from '../../shared/product-start.component';
import type { StartProductRequest } from '../../shared/models/gateway.models';

@Component({
  standalone: true,
  imports: [Toast, CorpDataTableComponent, ProductStartComponent],
  providers: [MessageService],
  template: `
    <p-toast />
    <div class="page stack">
      <corp-data-table
        title="Comptes"
        [subtitle]="accountsLabel()"
        [(query)]="accQuery"
        [searchable]="true"
        searchPlaceholder="Rechercher un compte, un IBAN…"
        [footer]="accountsFooter()"
      >
        <div
          class="corp-dt-table"
          style="--cols: minmax(220px,2fr) minmax(200px,1.6fr) minmax(120px,1fr) minmax(120px,1fr)"
        >
          <div class="corp-dt-thead" style="grid-template-columns: var(--cols)">
            <span>Compte</span>
            <span>IBAN</span>
            <span class="end">Solde</span>
            <span></span>
          </div>
          @for (a of filteredAccounts(); track a.id) {
            <div class="corp-dt-row" style="grid-template-columns: var(--cols)">
              <div class="corp-dt-id">
                <span class="corp-dt-av"><i class="pi pi-wallet"></i></span>
                <div>
                  <strong>{{ a.name }}</strong>
                  <small>{{ a.id }} · {{ a.currency }}</small>
                </div>
              </div>
              <div><code>{{ a.iban }}</code></div>
              <div class="end amt">{{ fcfa(a.balance, a.currency) }}</div>
              <div class="corp-dt-acts">
                <button type="button" (click)="copy(a.iban)">Copier RIB</button>
              </div>
            </div>
          } @empty {
            <div class="corp-dt-empty">
              <i class="pi pi-wallet"></i>
              <strong>Aucun compte</strong>
              <p>Les comptes du périmètre apparaîtront ici.</p>
            </div>
          }
        </div>
      </corp-data-table>

      <corp-data-table
        title="Relevés"
        [subtitle]="statementsLabel()"
        [(query)]="stmtQuery"
        searchPlaceholder="Rechercher une période…"
        [footer]="statementsFooter()"
      >
        <div
          class="corp-dt-table"
          style="--cols: minmax(160px,1.2fr) minmax(200px,1.6fr) minmax(120px,1fr)"
        >
          <div class="corp-dt-thead" style="grid-template-columns: var(--cols)">
            <span>Période</span>
            <span>Compte</span>
            <span></span>
          </div>
          @for (s of filteredStatements(); track s.period + s.account) {
            <div class="corp-dt-row" style="grid-template-columns: var(--cols)">
              <div class="corp-dt-id">
                <span class="corp-dt-av"><i class="pi pi-file"></i></span>
                <div>
                  <strong>{{ s.period }}</strong>
                  <small>PDF</small>
                </div>
              </div>
              <div>{{ s.account }}</div>
              <div class="corp-dt-acts">
                <button type="button" (click)="download(s.period)">
                  <i class="pi pi-download"></i> PDF
                </button>
              </div>
            </div>
          } @empty {
            <div class="corp-dt-empty">
              <i class="pi pi-file"></i>
              <strong>Aucun relevé</strong>
              <p>Modifiez la recherche.</p>
            </div>
          }
        </div>
      </corp-data-table>
      @if (productBody(); as body) {
        @for (id of [body.customerReference]; track id) {
          <corp-product-start
            title="Relevé"
            subtitle="Document demandé au produit RELEVES."
            productCode="RELEVES"
            [startBody]="body"
            [autoStart]="true"
            cta="Redemander le relevé"
          />
        }
      }
    </div>
  `,
  styles: `
    .stack {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      font-weight: 600;
    }
  `
})
export class StatementsPage implements OnInit {
  private readonly api = inject(Payment2ApiClient);
  private readonly messages = inject(MessageService);
  readonly productBody = signal<StartProductRequest | null>(null);
  readonly accounts = signal<
    { id: string; name: string; balance: number; currency: string; iban: string }[]
  >([]);
  readonly statements = [
    { period: 'Août 2026', account: 'Compte exploitation' },
    { period: 'Juillet 2026', account: 'Compte exploitation' },
    { period: 'Août 2026', account: 'Compte salaires' }
  ];
  readonly accQuery = signal('');
  readonly stmtQuery = signal('');
  fcfa = formatAmount;

  readonly filteredAccounts = computed(() => {
    const q = this.accQuery().trim().toLowerCase();
    if (!q) return this.accounts();
    return this.accounts().filter((a) =>
      `${a.name} ${a.iban} ${a.id}`.toLowerCase().includes(q)
    );
  });

  readonly filteredStatements = computed(() => {
    const q = this.stmtQuery().trim().toLowerCase();
    if (!q) return this.statements;
    return this.statements.filter((s) =>
      `${s.period} ${s.account}`.toLowerCase().includes(q)
    );
  });

  readonly accountsLabel = computed(() => {
    const n = this.filteredAccounts().length;
    return `${n} compte${n > 1 ? 's' : ''} · coordonnées RIB`;
  });

  readonly statementsLabel = computed(() => {
    const n = this.filteredStatements().length;
    return `${n} relevé${n > 1 ? 's' : ''} disponibles`;
  });

  readonly accountsFooter = computed(
    () =>
      `${this.filteredAccounts().length} ligne${this.filteredAccounts().length > 1 ? 's' : ''} affichées`
  );

  readonly statementsFooter = computed(
    () =>
      `${this.filteredStatements().length} ligne${this.filteredStatements().length > 1 ? 's' : ''} affichées`
  );

  ngOnInit(): void {
    this.api.getAccounts().subscribe((a) => this.accounts.set(a));
  }

  async copy(iban: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(iban);
    } catch {
      /* ignore */
    }
    this.messages.add({ severity: 'success', summary: 'RIB copié', detail: iban });
  }

  download(period: string): void {
    this.productBody.set({
      customerReference: period,
      statementPeriod: period
    });
  }
}
