import {
  Component,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Toast } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { FormsModule } from '@angular/forms';
import { Payment2ApiClient } from '../../core/api/payment2-api.client';
import { GatewayScreenDriverService } from '../../core/journey/gateway-screen-driver.service';
import {
  JourneySessionService,
  type ProductJourney
} from '../../core/journey/journey-session.service';
import { GatewayJourneyComponent } from '../../shared/gateway-journey.component';
import type {
  GatewayBiller,
  GatewayBillerCategory,
  GatewayBillerProduct,
  GatewayCatalogItem
} from '../../shared/models/gateway.models';

const BILL_PRODUCT_CODE = 'BILL_PAYMENT';
const BILL_FALLBACK_NAME = 'Paiement de factures';

const DISPLAY_JOURNEY: ProductJourney = {
  productCode: BILL_PRODUCT_CODE,
  name: BILL_FALLBACK_NAME,
  journeyCode: 'BILL_PAYMENT',
  version: 1,
  steps: [
    { code: 'BILL_PICK', type: 'BILL_FORM', title: 'Facturier' },
    { code: 'GATEWAY', type: 'GATEWAY_FORM', title: 'Saisie' },
    { code: 'PIN', type: 'PIN', title: 'Confirmation' },
    { code: 'RESULT', type: 'RESULT', title: 'Résultat' }
  ]
};

function httpMessage(e: unknown): string {
  const err = e as { error?: { message?: string; detail?: string }; message?: string };
  return (
    err?.error?.message ||
    err?.error?.detail ||
    err?.message ||
    'Opération impossible'
  );
}

function productHint(p: GatewayBillerProduct): string {
  const journey = String(p.journeyCode || '').toUpperCase();
  if (journey === 'PREPAID') return 'Prépayé / recharge';
  if (journey === 'OPEN_BILLS') return 'Factures ouvertes';
  return p.lookupMode || p.code;
}

/**
 * Paiement de factures BILL_PAYMENT — catalogue payment-2 → startBillPayment
 * → IntegrationScreen (FORM / OTP / RESULT), comme le mobile.
 */
@Component({
  selector: 'corp-bills',
  standalone: true,
  imports: [FormsModule, RouterLink, Toast, GatewayJourneyComponent],
  providers: [MessageService],
  template: `
    <p-toast />
    <div class="page">
      <div class="page-head">
        <div>
          <h1>{{ productName() }}</h1>
          <p>Régies et fournisseurs — catalogue facturiers payment-2 (WEB / CORPORATE).</p>
        </div>
        <div class="corp-toolbar-acts">
          <a class="corp-btn ghost sm" routerLink="/app/transfers">Virements</a>
          <a class="corp-btn ghost sm" routerLink="/app/history">Historique</a>
        </div>
      </div>

      @if (loading()) {
        <div class="corp-form">
          <div class="corp-form-body center">
            <div class="corp-spinner" aria-hidden="true"></div>
            <p class="muted">Chargement du catalogue facturiers…</p>
          </div>
        </div>
      } @else if (!started()) {
        <div class="corp-form">
          <div class="corp-form-head">
            <i class="pi pi-file"></i>
            <strong>Nouvelle facture</strong>
            <span class="meta">BILL_PAYMENT</span>
          </div>
          <div class="corp-form-body">
            <div class="corp-alert info">
              <i class="pi pi-info-circle"></i>
              <div>
                <strong>Parcours gateway</strong>
                <p>Choisissez un facturier puis un produit — le formulaire est servi par payment-2.</p>
              </div>
            </div>

            @if (favorites().length) {
              <div class="corp-field">
                <span>Favoris</span>
                <div class="corp-pick-grid">
                  @for (f of favorites(); track f.id) {
                    <button
                      type="button"
                      class="corp-pick"
                      [class.on]="selectedBiller()?.code === f.id"
                      [disabled]="busy()"
                      (click)="selectFavorite(f)"
                    >
                      <strong>{{ f.label }}</strong>
                      <small>{{ f.sub || f.id }}</small>
                    </button>
                  }
                </div>
              </div>
            }

            @if (categories().length) {
              <div class="corp-field">
                <span>Catégorie</span>
                <div class="corp-pick-grid chips">
                  <button
                    type="button"
                    class="corp-pick"
                    [class.on]="!selectedCategory()"
                    (click)="filterCategory(null)"
                  >
                    <strong>Toutes</strong>
                  </button>
                  @for (c of categories(); track c.code) {
                    <button
                      type="button"
                      class="corp-pick"
                      [class.on]="selectedCategory() === c.code"
                      (click)="filterCategory(c.code)"
                    >
                      <strong>{{ c.label }}</strong>
                      <small>{{ c.billerCount }} facturier{{ c.billerCount > 1 ? 's' : '' }}</small>
                    </button>
                  }
                </div>
              </div>
            }

            <label class="corp-field">
              <span>Rechercher</span>
              <div class="corp-control">
                <i class="pi pi-search"></i>
                <input
                  type="search"
                  [(ngModel)]="searchQ"
                  (ngModelChange)="onSearch($event)"
                  placeholder="SONABEL, ONEA, Canal+…"
                />
              </div>
            </label>

            <div class="corp-field">
              <span>Facturiers</span>
              @if (filteredBillers().length) {
                <div class="corp-pick-grid">
                  @for (b of filteredBillers(); track b.code) {
                    <button
                      type="button"
                      class="corp-pick"
                      [class.on]="selectedBiller()?.code === b.code"
                      [disabled]="busy()"
                      (click)="selectBiller(b)"
                    >
                      <strong>{{ b.name }}</strong>
                      <small
                        >{{ b.categoryLabel || b.categoryCode || '—' }}
                        @if (b.productCount) {
                          · {{ b.productCount }} produit{{ b.productCount > 1 ? 's' : '' }}
                        }
                      </small>
                    </button>
                  }
                </div>
              } @else {
                <div class="corp-alert warn">
                  <i class="pi pi-exclamation-triangle"></i>
                  <div>
                    <strong>Aucun facturier</strong>
                    <p>Vérifiez le catalogue payment-2.</p>
                  </div>
                </div>
              }
            </div>

            @if (products().length > 1) {
              <div class="corp-field">
                <span>Produit — {{ selectedBiller()?.name }}</span>
                <div class="corp-pick-grid">
                  @for (p of products(); track p.code) {
                    <button
                      type="button"
                      class="corp-pick"
                      [disabled]="busy()"
                      (click)="selectProduct(p)"
                    >
                      <strong>{{ p.name }}</strong>
                      <small>{{ productHint(p) }}</small>
                    </button>
                  }
                </div>
                <button type="button" class="corp-btn ghost sm" (click)="clearProducts()">
                  Changer de facturier
                </button>
              </div>
            }

            @if (loadError()) {
              <div class="corp-alert warn">{{ loadError() }}</div>
            }
          </div>
          <div class="corp-form-foot">
            <span class="spacer"></span>
            @if (busy()) {
              <span class="corp-hint">Démarrage du parcours…</span>
            }
          </div>
        </div>
      } @else {
        <corp-gateway-journey
          #renderer
          [busy]="busy()"
          (formSubmit)="onGatewayFormSubmit($event)"
          (otpSubmit)="onConfirmOtp($event)"
          (abandon)="abandonJourney()"
          (done)="onDone()"
          (restart)="restartBill()"
        />
      }
    </div>
  `,
  styles: `
    .center {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      padding: 40px 18px;
    }
    .corp-spinner {
      margin: 0 auto;
    }
    .chips {
      grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
    }
  `
})
export class BillsPage implements OnInit, OnDestroy {
  @ViewChild('renderer') renderer?: GatewayJourneyComponent;

  private readonly api = inject(Payment2ApiClient);
  private readonly driver = inject(GatewayScreenDriverService);
  readonly session = inject(JourneySessionService);
  private readonly messages = inject(MessageService);
  private readonly router = inject(Router);

  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly started = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly productName = signal(BILL_FALLBACK_NAME);
  readonly billers = signal<GatewayBiller[]>([]);
  readonly categories = signal<GatewayBillerCategory[]>([]);
  readonly favorites = signal<GatewayCatalogItem[]>([]);
  readonly selectedCategory = signal<string | null>(null);
  readonly selectedBiller = signal<GatewayBiller | null>(null);
  readonly products = signal<GatewayBillerProduct[]>([]);

  searchQ = '';
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  readonly filteredBillers = computed(() => {
    const cat = this.selectedCategory();
    const q = this.searchQ.trim().toLowerCase();
    return this.billers().filter((b) => {
      if (b.actif === false) return false;
      if (cat && b.categoryCode !== cat) return false;
      if (!q) return true;
      const hay = `${b.code} ${b.name} ${b.categoryLabel || ''}`.toLowerCase();
      return hay.includes(q);
    });
  });

  readonly productHint = productHint;

  async ngOnInit(): Promise<void> {
    try {
      const attemptId = crypto.randomUUID();
      this.session.start({ ...DISPLAY_JOURNEY }, attemptId);

      const [layout, page, cats] = await Promise.all([
        firstValueFrom(this.api.getProductCatalog(BILL_PRODUCT_CODE, { channel: 'WEB' })),
        firstValueFrom(this.api.listBillers({ page: 0, size: 50 })),
        firstValueFrom(this.api.listBillerCategories())
      ]);

      this.productName.set(BILL_FALLBACK_NAME);
      this.categories.set(cats || []);

      const favSection = (layout.sections || []).find(
        (s) =>
          String(s.displayKind || '').toUpperCase() === 'SHORTCUT_SLIDE' &&
          (s.id === 'favorites' || String(s.title || '').toLowerCase().includes('favor'))
      );
      // Prefer section id favorites; else first SHORTCUT that is not payProvider
      const fav =
        favSection ||
        (layout.sections || []).find(
          (s) =>
            String(s.displayKind || '').toUpperCase() === 'SHORTCUT_SLIDE' &&
            s.bindsTo !== 'payProvider' &&
            s.id !== 'payProvider'
        );
      if (fav?.items?.length) {
        this.favorites.set(fav.items);
      }

      let billers = (page.items || []).filter((b) => b.actif !== false);
      if (!billers.length) {
        // Repli : items LEAF_LIST du catalogue
        const leaf = (layout.sections || []).find(
          (s) => String(s.displayKind || '').toUpperCase() === 'LEAF_LIST'
        );
        billers = (leaf?.items || []).map((it) => {
          const meta = it.meta ?? {};
          return {
            id: it.id,
            code: String(meta['code'] ?? it.id),
            name: it.label,
            actif: true,
            categoryCode: typeof meta['category'] === 'string' ? meta['category'] : null,
            categoryLabel: it.sub || null
          } as GatewayBiller;
        });
      }
      this.billers.set(billers);

      if (!billers.length) {
        this.loadError.set('Aucun facturier renvoyé par payment-2.');
      }
    } catch (e) {
      this.loadError.set(httpMessage(e));
    } finally {
      this.loading.set(false);
    }
  }

  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.driver.stopPolling();
    this.session.reset();
  }

  filterCategory(code: string | null): void {
    this.selectedCategory.set(code);
    this.clearProducts();
  }

  onSearch(_q: string): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      /* filteredBillers is computed from searchQ */
    }, 150);
  }

  selectFavorite(item: GatewayCatalogItem): void {
    const code = String(item.meta?.['code'] ?? item.id);
    const found = this.billers().find((b) => b.code === code);
    if (found) {
      void this.selectBiller(found);
      return;
    }
    void this.selectBiller({
      id: item.id,
      code,
      name: item.label,
      actif: true
    });
  }

  async selectBiller(biller: GatewayBiller): Promise<void> {
    this.selectedBiller.set(biller);
    this.products.set([]);
    this.session.patchAnswers({
      billerCode: biller.code,
      billerName: biller.name
    });
    this.busy.set(true);
    this.loadError.set(null);
    try {
      const products = (await firstValueFrom(this.api.listBillerProducts(biller.code))).filter(
        (p) => p.actif !== false
      );
      if (!products.length) {
        this.messages.add({
          severity: 'warn',
          summary: 'Facture',
          detail: `Aucun produit actif pour ${biller.code}`
        });
        return;
      }
      if (products.length === 1) {
        await this.startJourney(biller, products[0]);
        return;
      }
      this.products.set(
        [...products].sort((a, b) => (a.ordreAffichage ?? 0) - (b.ordreAffichage ?? 0))
      );
    } catch (e) {
      this.messages.add({
        severity: 'error',
        summary: 'Facture',
        detail: httpMessage(e) || 'Produits indisponibles'
      });
    } finally {
      this.busy.set(false);
    }
  }

  async selectProduct(product: GatewayBillerProduct): Promise<void> {
    const biller = this.selectedBiller();
    if (!biller) return;
    await this.startJourney(biller, product);
  }

  clearProducts(): void {
    this.products.set([]);
    this.selectedBiller.set(null);
  }

  private async startJourney(
    biller: GatewayBiller,
    product: GatewayBillerProduct
  ): Promise<void> {
    const attemptId = this.session.attemptId() || crypto.randomUUID();
    if (!this.session.attemptId()) {
      this.session.start({ ...DISPLAY_JOURNEY }, attemptId);
    }

    this.busy.set(true);
    this.loadError.set(null);
    try {
      this.session.patchAnswers({
        billerCode: biller.code,
        billerName: biller.name,
        productCode: product.code,
        productName: product.name,
        productJourneyCode: product.journeyCode,
        lookupMode: product.lookupMode,
        amountPolicy: product.amountPolicy
      });

      const screen = await firstValueFrom(
        this.api.startBillPayment({
          currency: biller.defaultCurrency || 'XOF',
          customerReference: `WEB-BILL-${Date.now()}`,
          billerCode: biller.code,
          productCode: product.code,
          idempotencyKey: attemptId,
          channel: 'WEB',
          accessChannel: 'WEB',
          audience: 'CORPORATE',
          productAudience: 'CORPORATE'
        })
      );

      this.started.set(true);
      this.products.set([]);
      await this.driver.drive(screen, {
        onOtpPrompt: () => this.renderer?.clearPin(),
        onTooDeep: () =>
          this.messages.add({
            severity: 'warn',
            summary: 'Parcours',
            detail: 'Parcours trop long — réessayez'
          })
      });
    } catch (e) {
      this.messages.add({
        severity: 'error',
        summary: 'Facture',
        detail: httpMessage(e) || 'Impossible de démarrer le paiement'
      });
      this.started.set(false);
    } finally {
      this.busy.set(false);
    }
  }

  async onGatewayFormSubmit(values: Record<string, unknown>): Promise<void> {
    const merged = this.normalizeBillAnswers({
      ...this.session.answers(),
      ...values
    });
    this.session.patchAnswers(merged);
    await this.send('SUBMIT_FORM', merged, 'Validation échouée');
  }

  async onConfirmOtp(otp: string): Promise<void> {
    await this.send('SUBMIT_OTP', { otp }, 'Code refusé');
  }

  abandonJourney(): void {
    this.driver.stopPolling();
    this.session.setGatewayScreen(null);
    this.started.set(false);
    this.clearProducts();
    const attemptId = crypto.randomUUID();
    this.session.start({ ...DISPLAY_JOURNEY, name: this.productName() }, attemptId);
  }

  restartBill(): void {
    this.abandonJourney();
  }

  async onDone(): Promise<void> {
    this.driver.stopPolling();
    await this.router.navigateByUrl('/app/dashboard');
  }

  private normalizeBillAnswers(values: Record<string, unknown>): Record<string, unknown> {
    const out = { ...values };
    // Harmonise les alias courants des formulaires facture
    if (out['meterNumber'] && !out['subscriberReference']) {
      out['subscriberReference'] = out['meterNumber'];
    }
    if (out['customerRef'] && !out['subscriberReference']) {
      out['subscriberReference'] = out['customerRef'];
    }
    if (out['billRef'] && !out['billReference']) {
      out['billReference'] = out['billRef'];
    }
    return out;
  }

  private async send(
    action: string,
    data: Record<string, unknown>,
    fallbackMessage: string
  ): Promise<void> {
    const paymentId = this.session.paymentOrder()?.paymentOrderId;
    if (!paymentId) return;

    this.busy.set(true);
    try {
      await this.driver.submit(paymentId, action, data, {
        onOtpPrompt: () => this.renderer?.clearPin()
      });
    } catch (e) {
      this.messages.add({
        severity: 'error',
        summary: 'Erreur',
        detail: httpMessage(e) || fallbackMessage
      });
      this.renderer?.clearPin();
    } finally {
      this.busy.set(false);
    }
  }
}
