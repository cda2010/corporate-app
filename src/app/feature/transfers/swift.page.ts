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
import { formatAmount } from '../../shared/format';
import type {
  GatewayCatalogItem,
  GatewayTransferDestination
} from '../../shared/models/gateway.models';

const SWIFT_PRODUCT_CODE = 'SWIFT';
const SWIFT_FALLBACK_NAME = 'SWIFT';
/** Rail émetteur banque (casting SWIFT). */
const FALLBACK_SOURCE_RAIL = 'CORIS_BANK';
const DESTINATION_BINDING = 'destinationProvider';

const DISPLAY_JOURNEY: ProductJourney = {
  productCode: SWIFT_PRODUCT_CODE,
  name: SWIFT_FALLBACK_NAME,
  journeyCode: 'SWIFT',
  version: 1,
  steps: [
    { code: 'GATEWAY', type: 'GATEWAY_FORM', title: 'Saisie' },
    { code: 'PIN', type: 'PIN', title: 'Confirmation' },
    { code: 'RESULT', type: 'RESULT', title: 'Résultat' }
  ]
};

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

/** Destinations banque uniquement (comme mobile SWIFT). */
function isBankDestination(d: GatewayTransferDestination): boolean {
  const kind = String(d.participantKind || '').toUpperCase();
  if (!kind) return true;
  return kind === 'BANK' || kind === 'BANQUE';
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
 * SWIFT international — même branchement payment-2 que le mobile :
 * catalogue → startProduct → IntegrationScreen (FORM / OTP / RESULT).
 */
@Component({
  selector: 'corp-swift',
  standalone: true,
  imports: [FormsModule, RouterLink, Toast, GatewayJourneyComponent],
  providers: [MessageService],
  template: `
    <p-toast />
    <div class="page">
      <div class="page-head">
        <div>
          <h1>{{ productName() }}</h1>
          <p>Transfert international SWIFT/BIC — canal WEB / audience CORPORATE.</p>
        </div>
        <div class="corp-toolbar-acts">
          <a class="corp-btn ghost sm" routerLink="/app/transfers">Virements</a>
          <a class="corp-btn ghost sm" routerLink="/app/transfers/rtgs">RTGS</a>
          <a class="corp-btn ghost sm" routerLink="/app/beneficiaries">Bénéficiaires</a>
        </div>
      </div>

      @if (loading()) {
        <div class="corp-form">
          <div class="corp-form-body center">
            <div class="corp-spinner" aria-hidden="true"></div>
            <p class="muted">Chargement du catalogue SWIFT…</p>
          </div>
        </div>
      } @else if (!started()) {
        <div class="corp-form">
          <div class="corp-form-head">
            <i class="pi pi-globe"></i>
            <strong>Nouveau SWIFT</strong>
            <span class="meta">SWIFT</span>
          </div>
          <div class="corp-form-body">
            <div class="corp-alert info">
              <i class="pi pi-info-circle"></i>
              <div>
                <strong>Parcours international</strong>
                <p>
                  Compte à débiter + banque correspondante, puis saisie IBAN / BIC via le gateway
                  payment-2.
                </p>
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

            <div class="corp-field">
              <span>Banque / réseau destinataire</span>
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
                      <small>Compte bancaire international</small>
                    </button>
                  }
                </div>
              } @else {
                <div class="corp-alert warn">
                  <i class="pi pi-exclamation-triangle"></i>
                  <div>
                    <strong>Aucune banque SWIFT</strong>
                    <p>Vérifiez le catalogue payment-2 (participants BANK).</p>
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
              <i class="pi pi-globe"></i>
              {{ busy() ? 'Démarrage…' : 'Initier le SWIFT' }}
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
export class SwiftPage implements OnInit, OnDestroy {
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
  readonly productName = signal(SWIFT_FALLBACK_NAME);
  readonly destinations = signal<GatewayTransferDestination[]>([]);
  readonly destination = signal<GatewayTransferDestination | null>(null);
  readonly accounts = signal<CorpAccount[]>([]);

  selectedAccountId = '';

  readonly accountOptions = computed(() =>
    this.accounts().map((a) => ({
      id: a.id,
      label: `${a.name} — ${formatAmount(a.balance, a.currency)} · ${a.rail}`
    }))
  );

  readonly canStart = computed(
    () => !!this.destination() && !!this.selectedAccountId && !this.busy()
  );

  readonly limitsLabel = computed(() => {
    const d = this.destination();
    const min = Number(d?.minAmount ?? 0) || 100;
    const max = Number(d?.maxAmount ?? 0) || 0;
    const cur = this.accounts().find((a) => a.id === this.selectedAccountId)?.currency || 'EUR';
    if (max) {
      return `Entre ${formatAmount(min, cur)} et ${formatAmount(max, cur)} · IBAN / BIC`;
    }
    return `Transfert international · BIC / IBAN · ≥ ${formatAmount(min, cur)}`;
  });

  async ngOnInit(): Promise<void> {
    try {
      const accountsRaw = await firstValueFrom(this.api.getAccounts());
      const accounts: CorpAccount[] = accountsRaw
        .map((a) => ({
          id: a.id,
          name: a.name,
          balance: a.balance,
          currency: a.currency,
          iban: a.iban,
          rail: (a.rail || FALLBACK_SOURCE_RAIL).trim().toUpperCase()
        }))
        // SWIFT part d’un rail banque lorsque possible.
        .sort((a, b) => {
          const bank = (r: string) => (r === FALLBACK_SOURCE_RAIL ? 0 : 1);
          return bank(a.rail) - bank(b.rail);
        });
      this.accounts.set(accounts);
      const preferredAcc =
        accounts.find((a) => a.rail === FALLBACK_SOURCE_RAIL) || accounts[0];
      this.selectedAccountId = preferredAcc?.id ?? '';

      const attemptId = crypto.randomUUID();
      this.session.start({ ...DISPLAY_JOURNEY }, attemptId);

      const layout = await firstValueFrom(
        this.api.getProductCatalog(SWIFT_PRODUCT_CODE, { channel: 'WEB' })
      );
      if (layout.productCode) {
        this.productName.set(SWIFT_FALLBACK_NAME);
      }

      let receivers: GatewayTransferDestination[] = [];
      const destSection = (layout.sections || []).find(
        (s) => s.bindsTo === DESTINATION_BINDING
      );
      if (destSection && (destSection.items?.length ?? 0) > 0) {
        receivers = (destSection.items || [])
          .map(toDestination)
          .filter((d) => d.canReceive !== false && isBankDestination(d));
      }
      if (!receivers.length) {
        const all = await firstValueFrom(this.api.listTransferDestinations());
        receivers = all.filter((d) => d.canReceive !== false && isBankDestination(d));
      }
      this.destinations.set(receivers);

      if (!receivers.length) {
        this.loadError.set('Aucune banque destinataire SWIFT renvoyée par payment-2.');
      }

      const preferred =
        receivers.find((d) => d.code === 'CORIS_BANK_INTL') ||
        receivers.find((d) => d.code === FALLBACK_SOURCE_RAIL) ||
        receivers[0] ||
        null;
      this.destination.set(preferred);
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
    /* currency / rail lus à start() */
  }

  selectDestination(dest: GatewayTransferDestination): void {
    this.destination.set(dest);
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
      // Devise : compte sélectionné, sinon EUR (casting international).
      const currency = (account?.currency || 'EUR').toUpperCase();

      const screen = await firstValueFrom(
        this.api.startProduct(SWIFT_PRODUCT_CODE, {
          provider,
          destinationProvider: dest.code,
          currency,
          customerReference: `WEB-SWIFT-${Date.now()}`,
          idempotencyKey: attemptId,
          channel: 'WEB',
          accessChannel: 'WEB',
          audience: 'CORPORATE',
          productAudience: 'CORPORATE'
        })
      );

      this.session.patchAnswers({
        productName: this.productName(),
        destinationName: dest.name || dest.code,
        ...(account
          ? {
              sourceAccount: account.iban,
              sourceAccountId: account.id,
              sourceAccountName: account.name,
              sourceRail: account.rail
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
        summary: 'SWIFT',
        detail: httpMessage(e) || 'SWIFT impossible à démarrer'
      });
      this.started.set(false);
    } finally {
      this.busy.set(false);
    }
  }

  async onGatewayFormSubmit(values: Record<string, unknown>): Promise<void> {
    this.session.patchAnswers(values);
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
}
