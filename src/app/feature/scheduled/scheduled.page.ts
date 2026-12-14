import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Toast } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { Payment2ApiClient, type ScheduleRow } from '../../core/api/payment2-api.client';
import { CorpDataTableComponent } from '../../shared/corp-data-table.component';
import { formatAmount } from '../../shared/format';
import { ProductStartComponent } from '../../shared/product-start.component';

@Component({
  standalone: true,
  imports: [Toast, CorpDataTableComponent, ProductStartComponent],
  providers: [MessageService],
  template: `
    <p-toast />
    <div class="page">
      <corp-data-table
        title="Paiements programmés"
        [subtitle]="countLabel()"
        [(query)]="query"
        [tabs]="tabs()"
        [(activeTab)]="tab"
        [footer]="footerLabel()"
        searchPlaceholder="Rechercher un échéancier…"
      >
        <button type="button" class="corp-dt-btn primary" (click)="openProduct()" dtTools>
          Nouveau mandat
        </button>
        <div
          class="corp-dt-table"
          style="--cols: minmax(220px,2fr) minmax(110px,0.9fr) minmax(110px,0.9fr) minmax(110px,0.9fr) minmax(100px,0.8fr) minmax(120px,1fr)"
        >
          <div class="corp-dt-thead" style="grid-template-columns: var(--cols)">
            <span>Libellé</span>
            <span>Fréquence</span>
            <span>Prochaine</span>
            <span class="end">Montant</span>
            <span>Statut</span>
            <span></span>
          </div>
          @for (row of filtered(); track row.id) {
            <div class="corp-dt-row" style="grid-template-columns: var(--cols)">
              <div class="corp-dt-id">
                <span class="corp-dt-av"><i class="pi pi-calendar"></i></span>
                <div>
                  <strong>{{ row.label }}</strong>
                  <small>{{ row.id }}</small>
                </div>
              </div>
              <div>{{ row.frequency }}</div>
              <div>{{ row.nextRun }}</div>
              <div class="end amt">{{ fcfa(row.amount) }}</div>
              <div>
                <span class="corp-pill" [class]="row.status === 'ACTIVE' ? 'ok' : 'warn'">
                  {{ row.status === 'ACTIVE' ? 'Actif' : 'En pause' }}
                </span>
              </div>
              <div class="corp-dt-acts">
                <button type="button" (click)="toggle(row)">
                  {{ row.status === 'ACTIVE' ? 'Pause' : 'Reprendre' }}
                </button>
              </div>
            </div>
          } @empty {
            <div class="corp-dt-empty">
              <i class="pi pi-calendar"></i>
              <strong>Aucun échéancier</strong>
              <p>Les paiements récurrents apparaîtront ici.</p>
            </div>
          }
        </div>
      </corp-data-table>
      @if (showProduct()) {
        <corp-product-start
          title="Paiement programmé"
          subtitle="Mandat créé par le produit SCHEDULED_PAYMENT."
          productCode="SCHEDULED_PAYMENT"
          cta="Démarrer le mandat"
        />
      }
    </div>
  `
})
export class ScheduledPage implements OnInit {
  private readonly api = inject(Payment2ApiClient);
  private readonly messages = inject(MessageService);
  readonly rows = signal<ScheduleRow[]>([]);
  readonly showProduct = signal(false);
  readonly query = signal('');
  readonly tab = signal('ALL');
  fcfa = formatAmount;

  readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    const tab = this.tab();
    return this.rows().filter((r) => {
      if (tab === 'ACTIVE' && r.status !== 'ACTIVE') return false;
      if (tab === 'PAUSED' && r.status !== 'PAUSED') return false;
      if (!q) return true;
      return r.label.toLowerCase().includes(q);
    });
  });

  readonly tabs = computed(() => {
    const all = this.rows();
    return [
      { id: 'ALL', label: 'Tous', count: all.length },
      {
        id: 'ACTIVE',
        label: 'Actifs',
        count: all.filter((r) => r.status === 'ACTIVE').length
      },
      {
        id: 'PAUSED',
        label: 'En pause',
        count: all.filter((r) => r.status === 'PAUSED').length
      }
    ];
  });

  readonly countLabel = computed(() => {
    const n = this.filtered().length;
    return `${n} échéancier${n > 1 ? 's' : ''} · pause / reprise`;
  });

  readonly footerLabel = computed(
    () => `${this.filtered().length} ligne${this.filtered().length > 1 ? 's' : ''} affichées`
  );

  ngOnInit(): void {
    this.api.getSchedules().subscribe((list) => this.rows.set(list));
  }

  openProduct(): void {
    this.showProduct.set(true);
  }

  toggle(row: ScheduleRow): void {
    const next = row.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    this.rows.update((list) =>
      list.map((s) => (s.id === row.id ? { ...s, status: next } : s))
    );
    this.messages.add({
      severity: 'success',
      summary: next === 'PAUSED' ? 'En pause' : 'Repris',
      detail: row.label
    });
  }
}
