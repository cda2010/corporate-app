import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Payment2ApiClient, type TxRow } from '../../core/api/payment2-api.client';
import { OrgTreeService } from '../../core/org/org-tree.service';
import {
  CorpAdvancedFilterComponent,
  emptyCorpAdvCriteria,
  matchesAdvAmount,
  matchesAdvPeriod,
  matchesAdvStatus,
  type CorpAdvEntityOption,
  type CorpAdvFilterCriteria
} from '../../shared/corp-advanced-filter.component';
import { CorpDataTableComponent } from '../../shared/corp-data-table.component';
import { formatAmount, formatDate } from '../../shared/format';

@Component({
  standalone: true,
  imports: [CorpDataTableComponent, CorpAdvancedFilterComponent],
  template: `
    <div class="page">
      <corp-advanced-filter
        [(open)]="advOpen"
        [(criteria)]="advCriteria"
        [entities]="entityOptions()"
        [resultCount]="filtered().length"
        (apply)="onApply($event)"
        (reset)="page.set(1)"
      />

      <corp-data-table
        title="Historique"
        [subtitle]="countLabel()"
        [searchable]="false"
        [tabs]="tabs()"
        [(activeTab)]="tab"
        [footer]="footerLabel()"
      >
        <button type="button" class="corp-dt-btn" (click)="advOpen.set(!advOpen())" dtTools>
          <i class="pi pi-filter"></i> Filtres
        </button>
        <button type="button" class="corp-dt-btn" dtTools>
          <i class="pi pi-download"></i> Exporter
        </button>

        <div
          class="corp-dt-table"
          style="--cols: minmax(220px,2.1fr) minmax(120px,1fr) minmax(110px,1fr) minmax(120px,1fr) 40px"
        >
          <div class="corp-dt-thead" style="grid-template-columns: var(--cols)">
            <span>Opération</span>
            <span>Produit</span>
            <span>Statut</span>
            <span class="end">Montant</span>
            <span></span>
          </div>
          @for (row of paged(); track row.id) {
            <div class="corp-dt-row" style="grid-template-columns: var(--cols)">
              <div class="corp-dt-id">
                <span class="corp-dt-av" [class.in]="row.amount >= 0" [class.out]="row.amount < 0">
                  <i
                    class="pi"
                    [class.pi-arrow-down-left]="row.amount >= 0"
                    [class.pi-arrow-up-right]="row.amount < 0"
                  ></i>
                </span>
                <div>
                  <strong>{{ row.label }}</strong>
                  <small>{{ row.id }} · {{ when(row.at) }}</small>
                </div>
              </div>
              <div>
                <div>{{ row.product || '—' }}</div>
                <div class="cell-sub">{{ entityName(row.entityId) }}</div>
              </div>
              <div>
                <span class="corp-pill" [class]="pill(row.status)">{{ statusLabel(row.status) }}</span>
              </div>
              <div class="end" [class.amt-ok]="row.amount >= 0" [class.amt]="row.amount < 0">
                {{ row.amount >= 0 ? '+ ' : '− ' }}{{ fcfa(Math.abs(row.amount), row.currency) }}
              </div>
              <button type="button" class="corp-dt-more" aria-label="Actions">
                <i class="pi pi-ellipsis-v"></i>
              </button>
            </div>
          } @empty {
            <div class="corp-dt-empty">
              <i class="pi pi-search"></i>
              <strong>Aucune opération ne correspond</strong>
              <p>Modifiez la recherche ou changez de filtre.</p>
            </div>
          }
        </div>

        <div class="corp-dt-pager" dtPager>
          <button type="button" [disabled]="page() <= 1" (click)="page.set(page() - 1)">
            <i class="pi pi-chevron-left"></i>
          </button>
          @for (p of pages(); track p) {
            <button type="button" [class.on]="page() === p" (click)="page.set(p)">{{ p }}</button>
          }
          <button type="button" [disabled]="page() >= pageCount()" (click)="page.set(page() + 1)">
            <i class="pi pi-chevron-right"></i>
          </button>
        </div>
      </corp-data-table>
    </div>
  `
})
export class HistoryPage implements OnInit {
  private readonly api = inject(Payment2ApiClient);
  private readonly org = inject(OrgTreeService);

  readonly rows = signal<TxRow[]>([]);
  readonly tab = signal('ALL');
  readonly page = signal(1);
  readonly perPage = 8;
  readonly Math = Math;
  fcfa = formatAmount;
  when = formatDate;

  readonly advOpen = signal(true);
  readonly advCriteria = signal<CorpAdvFilterCriteria>(emptyCorpAdvCriteria());

  readonly entityOptions = computed<CorpAdvEntityOption[]>(() =>
    this.org.legalEntities().map((n) => ({ id: n.id, label: n.name }))
  );

  readonly filtered = computed(() => {
    const tab = this.tab();
    const c = this.advCriteria();
    const q = c.search.trim().toLowerCase();
    return this.rows().filter((r) => {
      if (tab === 'IN' && r.amount < 0) return false;
      if (tab === 'OUT' && r.amount >= 0) return false;
      if (tab === 'PEND' && !isAwaitingValidation(r.status)) return false;
      if (tab === 'FAIL' && !/FAIL|REJ/.test(r.status.toUpperCase())) return false;
      if (!matchesAdvPeriod(r.at, c)) return false;
      if (!matchesAdvAmount(r.amount, c)) return false;
      if (!matchesAdvStatus(r.status, r.channel, c)) return false;
      if (c.entityIds.length && (!r.entityId || !c.entityIds.includes(r.entityId))) {
        return false;
      }
      if (!q) return true;
      return `${r.label} ${r.id} ${r.product ?? ''} ${r.entityId ?? ''}`.toLowerCase().includes(q);
    });
  });

  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filtered().length / this.perPage)));

  readonly paged = computed(() => {
    const p = Math.min(this.page(), this.pageCount());
    const start = (p - 1) * this.perPage;
    return this.filtered().slice(start, start + this.perPage);
  });

  readonly pages = computed(() => Array.from({ length: this.pageCount() }, (_, i) => i + 1));

  readonly tabs = computed(() => {
    const all = this.rows();
    return [
      { id: 'ALL', label: 'Toutes', count: all.length },
      { id: 'IN', label: 'Entrantes', count: all.filter((r) => r.amount >= 0).length },
      { id: 'OUT', label: 'Sortantes', count: all.filter((r) => r.amount < 0).length },
      {
        id: 'PEND',
        label: 'À valider',
        count: all.filter((r) => isAwaitingValidation(r.status)).length
      },
      {
        id: 'FAIL',
        label: 'Rejetées',
        count: all.filter((r) => /FAIL|REJ/.test(r.status.toUpperCase())).length
      }
    ];
  });

  readonly countLabel = computed(() => {
    const n = this.filtered().length;
    const tab = this.tabs().find((t) => t.id === this.tab());
    return `${n} opération${n > 1 ? 's' : ''} · ${tab?.label.toLowerCase() ?? 'tous les statuts'}`;
  });

  readonly footerLabel = computed(
    () =>
      `Page ${Math.min(this.page(), this.pageCount())} sur ${this.pageCount()} · ${this.paged().length} lignes affichées`
  );

  ngOnInit(): void {
    this.api.getTransactions().subscribe((p) => this.rows.set(p.items));
  }

  onApply(_c: CorpAdvFilterCriteria): void {
    this.page.set(1);
  }

  entityName(id: string | undefined): string {
    if (!id) return '—';
    return this.org.legalEntities().find((n) => n.id === id)?.name ?? id;
  }

  pill(status: string): string {
    const s = status.toUpperCase();
    if (s.includes('SUCCESS')) return 'ok';
    if (isAwaitingValidation(s)) return 'warn';
    if (s.includes('PROCESS') || s.includes('PROGRESS') || s.includes('WAIT')) return 'info';
    if (s.includes('FAIL') || s.includes('REJ')) return 'danger';
    return 'info';
  }

  statusLabel(status: string): string {
    const s = status.toUpperCase();
    if (s.includes('SUCCESS')) return 'Validé';
    if (s.includes('WAITING_APPROVAL') || s.includes('APPROVAL')) return 'À valider';
    if (s.includes('PEND')) return 'À valider';
    if (s.includes('PROCESS') || s.includes('PROGRESS') || s.includes('WAIT')) return 'En cours';
    if (s.includes('FAIL') || s.includes('REJ')) return 'Rejeté';
    return status;
  }
}

/** PENDING, WAITING_APPROVAL, AWAITING_APPROVAL… */
function isAwaitingValidation(status: string): boolean {
  const s = status.toUpperCase();
  return (
    s.includes('WAITING_APPROVAL') ||
    s.includes('AWAITING_APPROVAL') ||
    (s.includes('PEND') && !s.includes('PENDING_AUTH')) ||
    (s.includes('APPROVAL') && !s.includes('APPROVED'))
  );
}
