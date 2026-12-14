import {
  Component,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Toast } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { FormsModule } from '@angular/forms';
import {
  Payment2ApiClient,
  type Beneficiary
} from '../../core/api/payment2-api.client';
import { GatewayScreenDriverService } from '../../core/journey/gateway-screen-driver.service';
import {
  JourneySessionService,
  type ProductJourney
} from '../../core/journey/journey-session.service';
import { GatewayJourneyComponent } from '../../shared/gateway-journey.component';
import { formatAmount } from '../../shared/format';
import type {
  GatewayCatalogItem,
  GatewayTransferDestination
} from '../../shared/models/gateway.models';

const TRANSFER_PRODUCT_CODE = 'ACCOUNT_TRANSFER';
const TRANSFER_FALLBACK_NAME = 'Virement';
/** Rail émetteur corporate par défaut (comptes Identity CORIS_BANK). */
const FALLBACK_SOURCE_RAIL = 'CORIS_BANK';
const DESTINATION_BINDING = 'destinationProvider';
const BENEFICIARY_BINDING = 'beneficiaryId';

const DISPLAY_JOURNEY: ProductJourney = {
  productCode: TRANSFER_PRODUCT_CODE,
  name: TRANSFER_FALLBACK_NAME,
  journeyCode: 'ACCOUNT_TRANSFER',
  version: 1,
  steps: [
    { code: 'GATEWAY', type: 'GATEWAY_FORM', title: 'Saisie' },
    { code: 'PIN', type: 'PIN', title: 'Confirmation' },
    { code: 'RESULT', type: 'RESULT', title: 'Résultat' }
  ]
};

interface SelectedBeneficiary {
  id: string;
  label: string;
  destinationProvider: string;
  phone?: string;
  accountNumber?: string;
}

interface CorpAccount {
  id: string;
  name: string;
  balance: number;
  currency: string;
  iban: string;
  rail: string;
}

function toDestination(item: GatewayCatalogItem): GatewayTransferDestination {
  const meta = item.meta ?? {};
  const num = (v: unknown): number | null => (typeof v === 'number' ? v : Number(v) || null);
  return {
    code: String(meta['code'] ?? item.id),
    name: item.label,
    participantKind: typeof meta['participantKind'] === 'string' ? meta['participantKind'] : null,
    canEmit: meta['canEmit'] !== false,
    canReceive: meta['canReceive'] !== false,
    minAmount: num(meta['minAmount']),
    maxAmount: num(meta['maxAmount'])
  };
}

function toBeneficiary(item: GatewayCatalogItem): SelectedBeneficiary {
  const meta = item.meta ?? {};
  const str = (k: string): string | undefined => {
    const v = meta[k];
    return typeof v === 'string' && v.trim() ? v.trim() : undefined;
  };
  return {
    id: item.id,
    label: item.label,
    destinationProvider: str('destinationProvider') || '',
    phone: str('phone') || str('destPhone'),
    accountNumber: str('accountNumber') || str('destAccount')
  };
}

function httpMessage(e: unknown): string {
  const err = e as { error?: { message?: string; detail?: string }; message?: string };
  return (
    err?.error?.message ||
    err?.error?.detail ||
    err?.message ||
    'Opération impossible'
  );
}

/**
 * Virement ACCOUNT_TRANSFER — même branchement payment-2 que le mobile :
 * catalogue → startProduct → IntegrationScreen (FORM / OTP / RESULT).
 */
@Component({
  selector: 'corp-transfers',
  standalone: true,
  imports: [FormsModule, RouterLink, Toast, GatewayJourneyComponent],
  providers: [MessageService],
  template: `
    <p-toast />
    <div class="page">
      <div class="page-head">
        <div>
          <h1>{{ productName() }}</h1>
          <p>Transferts domestiques via payment-2 — canal WEB / audience CORPORATE.</p>
        </div>
        <div class="corp-toolbar-acts">
          <a class="corp-btn ghost sm" routerLink="/app/transfers/rtgs">RTGS</a>
          <a class="corp-btn ghost sm" routerLink="/app/transfers/swift">SWIFT</a>
          <a class="corp-btn ghost sm" routerLink="/app/beneficiaries">Bénéficiaires</a>
        </div>
      </div>

      @if (loading()) {
        <div class="corp-form">
          <div class="corp-form-body center">
            <div class="corp-spinner" aria-hidden="true"></div>
            <p class="muted">Chargement du catalogue…</p>
          </div>
        </div>
      } @else if (!started()) {
        <div class="corp-form">
          <div class="corp-form-head">
            <i class="pi pi-send"></i>
            <strong>Nouveau virement</strong>
            <span class="meta">ACCOUNT_TRANSFER</span>
          </div>
          <div class="corp-form-body">
            <div class="corp-alert info">
              <i class="pi pi-info-circle"></i>
              <div>
                <strong>Moteur gateway</strong>
                <p>Même parcours que l’app mobile — catalogue + IntegrationScreen.</p>
              </div>
            </div>

            <label class="corp-field">
              <span>Compte à débiter</span>
              <div class="corp-control">
                <i class="pi pi-wallet"></i>
                <select
                  [(ngModel)]="selectedAccountId"
                  (ngModelChange)="onAccountChange($event)"
                >
                  <option value="" disabled>Choisir un compte</option>
                  @for (a of accountOptions(); track a.id) {
                    <option [value]="a.id">{{ a.label }}</option>
                  }
                </select>
              </div>
            </label>

            @if (beneficiaryItems().length) {
              <div class="corp-field">
                <span>Carnet — destinataires enregistrés</span>
                <div class="corp-pick-grid">
                  @for (b of beneficiaryItems(); track b.id) {
                    <button
                      type="button"
                      class="corp-pick"
                      [class.on]="beneficiary()?.id === b.id"
                      (click)="selectBeneficiaryItem(b)"
                    >
                      <strong>{{ b.label }}</strong>
                      <small>{{ b.sub || metaProvider(b) }}</small>
                    </button>
                  }
                </div>
              </div>
            }

            <div class="corp-field">
              <span>Réseau destinataire</span>
              @if (destinations().length) {
                <div class="corp-pick-grid">
                  @for (d of destinations(); track d.code) {
                    <button
                      type="button"
                      class="corp-pick"
                      [class.on]="destination()?.code === d.code"
                      (click)="selectDestination(d)"
                    >
                      <strong>{{ d.name || d.code }}</strong>
                      <small>{{ d.participantKind === 'BANK' ? 'Compte bancaire' : 'Wallet' }}</small>
                    </button>
                  }
                </div>
              } @else {
                <div class="corp-alert warn">
                  <i class="pi pi-exclamation-triangle"></i>
                  <div>
                    <strong>Aucune destination</strong>
                    <p>Vérifiez la connexion payment-2.</p>
                  </div>
                </div>
              }
            </div>

            @if (limitsLabel()) {
              <p class="corp-hint">{{ limitsLabel() }}</p>
            }

            @if (loadError()) {
              <div class="corp-alert warn">{{ loadError() }}</div>
            }
          </div>
          <div class="corp-form-foot">
            <span class="spacer"></span>
            <button
              type="button"
              class="corp-btn primary"
              [disabled]="!canStart()"
              (click)="start()"
            >
              <i class="pi pi-send"></i>
              {{ busy() ? 'Démarrage…' : 'Initier le virement' }}
            </button>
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
          (restart)="restartTransfer()"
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
  `
})
export class TransfersPage implements OnInit, OnDestroy {
  @ViewChild('renderer') renderer?: GatewayJourneyComponent;

  private readonly api = inject(Payment2ApiClient);
  private readonly driver = inject(GatewayScreenDriverService);
  readonly session = inject(JourneySessionService);
  private readonly messages = inject(MessageService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly started = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly productName = signal(TRANSFER_FALLBACK_NAME);
  readonly destinations = signal<GatewayTransferDestination[]>([]);
  readonly destination = signal<GatewayTransferDestination | null>(null);
  readonly beneficiary = signal<SelectedBeneficiary | null>(null);
  readonly beneficiaryItems = signal<GatewayCatalogItem[]>([]);
  readonly accounts = signal<CorpAccount[]>([]);

  selectedAccountId = '';
  selectedDestinationCode = '';

  readonly accountOptions = computed(() =>
    this.accounts().map((a) => ({
      id: a.id,
      label: `${a.name} — ${formatAmount(a.balance, a.currency)}`
    }))
  );

  readonly canStart = computed(() => !!this.destination() && !!this.selectedAccountId && !this.busy());

  readonly limitsLabel = computed(() => {
    const d = this.destination();
    if (!d) return '';
    const min = Number(d.minAmount ?? 0) || 0;
    const max = Number(d.maxAmount ?? 0) || 0;
    if (!min && !max) return '';
    if (min && max) return `Entre ${formatAmount(min)} et ${formatAmount(max)}`;
    if (min) return `Minimum ${formatAmount(min)}`;
    return `Maximum ${formatAmount(max)}`;
  });

  async ngOnInit(): Promise<void> {
    try {
      const accountsRaw = await firstValueFrom(this.api.getAccounts());
      const accounts: CorpAccount[] = accountsRaw.map((a) => ({
        id: a.id,
        name: a.name,
        balance: a.balance,
        currency: a.currency,
        iban: a.iban,
        rail: (a.rail || FALLBACK_SOURCE_RAIL).trim().toUpperCase()
      }));
      this.accounts.set(accounts);
      // Préférer un compte bancaire pour le virement domestique.
      const preferredAcc =
        accounts.find((a) => a.rail === FALLBACK_SOURCE_RAIL) || accounts[0];
      this.selectedAccountId = preferredAcc?.id ?? '';

      const attemptId = crypto.randomUUID();
      this.session.start({ ...DISPLAY_JOURNEY }, attemptId);

      const layout = await firstValueFrom(
        this.api.getProductCatalog(TRANSFER_PRODUCT_CODE, { channel: 'WEB' })
      );
      if (layout.journeyCode) {
        this.productName.set(TRANSFER_FALLBACK_NAME);
      }

      const sections = layout.sections || [];
      const benefSection = sections.find(
        (s) => s.bindsTo === BENEFICIARY_BINDING && (s.items?.length ?? 0) > 0
      );
      this.beneficiaryItems.set(benefSection?.items ?? []);

      const destSection = sections.find((s) => s.bindsTo === DESTINATION_BINDING);
      let receivers: GatewayTransferDestination[] = [];
      if (destSection && (destSection.items?.length ?? 0) > 0) {
        receivers = (destSection.items || []).map(toDestination);
      }
      // Repli historique (comme mobile) si la présentation n’hydrate pas les items.
      if (!receivers.length) {
        const all = await firstValueFrom(this.api.listTransferDestinations());
        receivers = all.filter((d) => d.canReceive !== false);
      }
      this.destinations.set(receivers);

      if (!receivers.length) {
        this.loadError.set('Aucune destination transfert renvoyée par payment-2.');
      }

      const sourceRail = this.currentRail();
      const preferred =
        receivers.find((d) => d.code === sourceRail) ||
        receivers.find((d) => d.code === FALLBACK_SOURCE_RAIL) ||
        receivers[0] ||
        null;
      this.destination.set(preferred);
      this.selectedDestinationCode = preferred?.code ?? '';

      this.applyBeneficiaryQuery();
    } catch (e) {
      this.loadError.set(httpMessage(e));
    } finally {
      this.loading.set(false);
    }
  }

  ngOnDestroy(): void {
    this.driver.stopPolling();
    this.session.reset();
  }

  onAccountChange(_id: string): void {
    const sourceRail = this.currentRail();
    const receivers = this.destinations();
    const preferred =
      receivers.find((d) => d.code === sourceRail) ||
      receivers.find((d) => d.code === FALLBACK_SOURCE_RAIL) ||
      this.destination() ||
      receivers[0] ||
      null;
    if (preferred) {
      this.destination.set(preferred);
      this.selectedDestinationCode = preferred.code;
    }
  }

  selectDestination(dest: GatewayTransferDestination): void {
    this.destination.set(dest);
    this.selectedDestinationCode = dest.code;
    const current = this.beneficiary();
    if (current && current.destinationProvider !== dest.code) {
      this.beneficiary.set(null);
    }
  }

  selectBeneficiaryItem(item: GatewayCatalogItem): void {
    const selected = toBeneficiary(item);
    this.beneficiary.set(selected);
    if (selected.destinationProvider) {
      const found = this.destinations().find((d) => d.code === selected.destinationProvider);
      if (found) {
        this.destination.set(found);
        this.selectedDestinationCode = found.code;
      }
    }
  }

  metaProvider(item: GatewayCatalogItem): string {
    const meta = item.meta ?? {};
    return String(meta['destinationProvider'] ?? meta['phone'] ?? meta['accountNumber'] ?? '');
  }

  async start(): Promise<void> {
    const dest = this.destination();
    const attemptId = this.session.attemptId();
    if (!dest || !attemptId) return;

    this.busy.set(true);
    this.loadError.set(null);
    try {
      const account = this.accounts().find((a) => a.id === this.selectedAccountId);
      const provider = account?.rail || FALLBACK_SOURCE_RAIL;
      const screen = await firstValueFrom(
        this.api.startProduct(TRANSFER_PRODUCT_CODE, {
          provider,
          destinationProvider: dest.code,
          currency: account?.currency || 'XOF',
          customerReference: `WEB-TRF-${Date.now()}`,
          idempotencyKey: attemptId,
          channel: 'WEB',
          accessChannel: 'WEB',
          audience: 'CORPORATE',
          productAudience: 'CORPORATE'
        })
      );

      const b = this.beneficiary();
      this.session.patchAnswers({
        productName: this.productName(),
        destinationName: b?.label || dest.name || dest.code,
        ...(b?.id ? { beneficiaryId: b.id } : {}),
        ...(b?.label ? { beneficiaryName: b.label } : {}),
        ...(b?.phone ? { destPhone: b.phone } : {}),
        ...(b?.accountNumber ? { destAccount: b.accountNumber } : {}),
        ...(account
          ? {
              sourceAccount: account.iban,
              sourceAccountId: account.id,
              sourceAccountName: account.name
            }
          : {})
      });

      this.started.set(true);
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
        summary: 'Virement',
        detail: httpMessage(e) || 'Transfert impossible à démarrer'
      });
      this.started.set(false);
    } finally {
      this.busy.set(false);
    }
  }

  async onGatewayFormSubmit(values: Record<string, unknown>): Promise<void> {
    this.session.patchAnswers(values);
    const beneficiary = values['destPhone'] ?? values['destAccount'];
    if (typeof beneficiary === 'string' && beneficiary.trim()) {
      this.session.patchAnswers({ beneficiaryName: beneficiary.trim() });
    }
    await this.send('SUBMIT_FORM', values, 'Validation échouée');
  }

  async onConfirmOtp(otp: string): Promise<void> {
    await this.send('SUBMIT_OTP', { otp }, 'Code refusé');
  }

  abandonJourney(): void {
    this.driver.stopPolling();
    this.session.setGatewayScreen(null);
    this.started.set(false);
    const attemptId = crypto.randomUUID();
    this.session.start({ ...DISPLAY_JOURNEY, name: this.productName() }, attemptId);
  }

  restartTransfer(): void {
    this.abandonJourney();
  }

  async onDone(): Promise<void> {
    this.driver.stopPolling();
    await this.router.navigateByUrl('/app/dashboard');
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

  private currentRail(): string {
    return (
      this.accounts().find((a) => a.id === this.selectedAccountId)?.rail || FALLBACK_SOURCE_RAIL
    );
  }

  private applyBeneficiaryQuery(): void {
    const q = this.route.snapshot.queryParamMap;
    const id = q.get('beneficiaryId')?.trim();
    if (id) {
      const item = this.beneficiaryItems().find((it) => it.id === id);
      if (item) {
        this.selectBeneficiaryItem(item);
        return;
      }
    }
    const provider = q.get('destinationProvider')?.trim();
    if (provider) {
      const found = this.destinations().find((d) => d.code === provider);
      if (found) {
        this.destination.set(found);
        this.selectedDestinationCode = found.code;
      }
    }
    // Fallback : carnet API si pas de section catalogue
    if (!this.beneficiaryItems().length) {
      void this.hydrateBeneficiariesFromApi(id);
    }
  }

  private async hydrateBeneficiariesFromApi(preselectId?: string | null): Promise<void> {
    try {
      const list = await firstValueFrom(this.api.getBeneficiaries());
      const items: GatewayCatalogItem[] = list
        .filter((b) => b.status === 'ACTIVE')
        .map((b) => beneficiaryToCatalogItem(b));
      this.beneficiaryItems.set(items);
      if (preselectId) {
        const item = items.find((it) => it.id === preselectId);
        if (item) this.selectBeneficiaryItem(item);
      }
    } catch {
      /* carnet optionnel */
    }
  }
}

function beneficiaryToCatalogItem(b: Beneficiary): GatewayCatalogItem {
  return {
    id: b.id,
    label: b.label,
    sub: b.accountOrPhone,
    meta: {
      destinationProvider: b.provider,
      phone: b.phone,
      accountNumber: b.accountNumber
    }
  };
}
