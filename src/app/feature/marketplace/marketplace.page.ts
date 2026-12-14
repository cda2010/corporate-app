import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Toast } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { Payment2ApiClient, type MarketOffer } from '../../core/api/payment2-api.client';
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
    <div class="page">
      <corp-data-table
        title="Marketplace"
        [subtitle]="countLabel()"
        [(query)]="query"
        [tabs]="tabs()"
        [(activeTab)]="tab"
        [footer]="footerLabel()"
        searchPlaceholder="Rechercher une offre…"
      >
        <div
          class="corp-dt-table"
          style="--cols: minmax(240px,2.2fr) minmax(140px,1.2fr) minmax(110px,0.9fr) minmax(110px,0.9fr) minmax(150px,1fr)"
        >
          <div class="corp-dt-thead" style="grid-template-columns: var(--cols)">
            <span>Offre</span>
            <span>Fournisseur</span>
            <span>Catégorie</span>
            <span class="end">Prix</span>
            <span></span>
          </div>
          @for (o of filtered(); track o.id) {
            <div class="corp-dt-row" style="grid-template-columns: var(--cols)">
              <div class="corp-dt-id">
                <span class="corp-dt-av"><i class="pi pi-shopping-bag"></i></span>
                <div>
                  <strong>{{ o.title }}</strong>
                  <small>{{ o.id }}</small>
                </div>
              </div>
              <div>{{ o.merchant }}</div>
              <div>
                <span class="corp-pill info">{{ o.category }}</span>
              </div>
              <div class="end amt">{{ fcfa(o.price) }}</div>
              <div class="corp-dt-acts">
                <button type="button" class="solid" (click)="request(o)">Demander l’achat</button>
              </div>
            </div>
          } @empty {
            <div class="corp-dt-empty">
              <i class="pi pi-shopping-bag"></i>
              <strong>Aucune offre</strong>
              <p>Modifiez la recherche ou le filtre catégorie.</p>
            </div>
          }
        </div>
      </corp-data-table>
      @if (productBody(); as body) {
        @for (id of [body.customerReference]; track id) {
          <corp-product-start
            title="Marketplace"
            subtitle="Achat envoyé au produit MARKETPLACE."
            productCode="MARKETPLACE"
            [startBody]="body"
            [autoStart]="true"
            cta="Renvoyer l'achat"
          />
        }
      }
    </div>
  `
})
export class MarketplacePage implements OnInit {
  private readonly api = inject(Payment2ApiClient);
  private readonly messages = inject(MessageService);
  readonly offers = signal<MarketOffer[]>([]);
  readonly productBody = signal<StartProductRequest | null>(null);
  readonly query = signal('');
  readonly tab = signal('ALL');
  fcfa = formatAmount;

  readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    const tab = this.tab();
    return this.offers().filter((o) => {
      if (tab !== 'ALL' && o.category !== tab) return false;
      if (!q) return true;
      return `${o.title} ${o.merchant} ${o.category}`.toLowerCase().includes(q);
    });
  });

  readonly tabs = computed(() => {
    const cats = [...new Set(this.offers().map((o) => o.category))];
    return [
      { id: 'ALL', label: 'Toutes', count: this.offers().length },
      ...cats.map((c) => ({
        id: c,
        label: c,
        count: this.offers().filter((o) => o.category === c).length
      }))
    ];
  });

  readonly countLabel = computed(() => {
    const n = this.filtered().length;
    return `${n} offre${n > 1 ? 's' : ''} · achat sous approbation`;
  });

  readonly footerLabel = computed(
    () => `${this.filtered().length} ligne${this.filtered().length > 1 ? 's' : ''} affichées`
  );

  ngOnInit(): void {
    this.api.getMarketplaceOffers().subscribe((list) => this.offers.set(list));
  }

  request(o: MarketOffer): void {
    this.productBody.set({
      amount: o.price,
      currency: 'XOF',
      customerReference: o.id,
      offerId: o.id,
      offerTitle: o.title,
      merchant: o.merchant
    });
  }
}
