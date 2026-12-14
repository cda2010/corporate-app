import { Component, OnInit, inject, input, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Payment2ApiClient } from '../core/api/payment2-api.client';
import { GatewayScreenDriverService } from '../core/journey/gateway-screen-driver.service';
import {
  JourneySessionService,
  type ProductJourney
} from '../core/journey/journey-session.service';
import { GatewayJourneyComponent } from './gateway-journey.component';
import type { StartProductRequest } from './models/gateway.models';

const DISPLAY_JOURNEY = (productCode: string, name: string): ProductJourney => ({
  productCode,
  name,
  journeyCode: productCode,
  version: 1,
  steps: [
    { code: 'GATEWAY', type: 'GATEWAY_FORM', title: 'Saisie' },
    { code: 'PIN', type: 'PIN', title: 'Confirmation' },
    { code: 'RESULT', type: 'RESULT', title: 'Résultat' }
  ]
});

/**
 * Host produit CORPORATE — démarre via Product Gateway puis pilote FORM / OTP / RESULT.
 * Utilisé pour les stubs (RTGS…) ; les pages riches (transfer/SWIFT/bills) ont leur propre collect.
 */
@Component({
  selector: 'corp-product-start',
  standalone: true,
  imports: [RouterLink, GatewayJourneyComponent],
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1>{{ title() }}</h1>
          <p>{{ subtitle() }}</p>
        </div>
        @if (backLink()) {
          <a class="corp-btn ghost" [routerLink]="backLink()!">{{ backLabel() }}</a>
        }
      </div>

      @if (!started()) {
        <div class="corp-form">
          <div class="corp-form-head">
            <i class="pi pi-box"></i>
            <strong>{{ title() }}</strong>
            <span class="meta">{{ productCode() }}</span>
          </div>
          <div class="corp-form-body">
            <div class="corp-alert info">
              <i class="pi pi-info-circle"></i>
              <div>
                <strong>Parcours payment-2</strong>
                <p>POST /gateway/products/{{ productCode() }} — canal WEB / audience CORPORATE.</p>
              </div>
            </div>
            <div class="meta-grid">
              <div class="corp-acc-row">
                <span>Code produit</span>
                <strong>{{ productCode() }}</strong>
              </div>
              <div class="corp-acc-row">
                <span>Canal</span>
                <strong>WEB / CORPORATE</strong>
              </div>
            </div>
            <p class="corp-hint">{{ hint() }}</p>
            @if (note()) {
              <div class="corp-alert" [class.ok]="!error()" [class.danger]="error()">
                {{ note() }}
              </div>
            }
          </div>
          <div class="corp-form-foot">
            <span class="spacer"></span>
            <button
              type="button"
              class="corp-btn primary"
              [disabled]="busy()"
              (click)="onStart()"
            >
              <i class="pi pi-play"></i> {{ busy() ? 'Démarrage…' : cta() }}
            </button>
          </div>
        </div>
      } @else {
        <corp-gateway-journey
          [busy]="busy()"
          (formSubmit)="onFormSubmit($event)"
          (otpSubmit)="onOtpSubmit($event)"
          (abandon)="onAbandon()"
          (done)="onDone()"
          (restart)="onRestart()"
        />
      }
    </div>
  `,
  styles: `
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
      gap: 9px;
    }
  `
})
export class ProductStartComponent implements OnInit {
  private readonly api = inject(Payment2ApiClient);
  private readonly driver = inject(GatewayScreenDriverService);
  private readonly session = inject(JourneySessionService);
  private readonly router = inject(Router);
  private readonly journeyUi = viewChild(GatewayJourneyComponent);

  readonly title = input.required<string>();
  readonly subtitle = input('');
  readonly productCode = input.required<string>();
  readonly cta = input('Démarrer le parcours');
  readonly hint = input(
    'Les écrans FORM / OTP / WAIT (validation) viennent de payment-2.'
  );
  readonly backLink = input<string | null>(null);
  readonly backLabel = input('Retour');
  readonly startBody = input<StartProductRequest>({});
  /** Démarre le produit dès l'affichage (le parent a déjà collecté les données). */
  readonly autoStart = input(false);

  readonly note = signal<string | null>(null);
  readonly error = signal(false);
  readonly busy = signal(false);
  readonly started = signal(false);

  ngOnInit(): void {
    if (this.autoStart()) void this.onStart();
  }

  async onStart(): Promise<void> {
    this.busy.set(true);
    this.error.set(false);
    this.note.set(null);
    const code = this.productCode();
    const attemptId = crypto.randomUUID();
    this.session.start(DISPLAY_JOURNEY(code, this.title()), attemptId);
    try {
      const screen = await firstValueFrom(
        this.api.startProduct(code, {
          ...this.startBody(),
          idempotencyKey: attemptId
        })
      );
      this.started.set(true);
      await this.driver.drive(screen, {
        onOtpPrompt: () => this.journeyUi()?.clearPin(),
        onTooDeep: () => {
          this.error.set(true);
          this.note.set('Parcours trop long — contactez le support.');
        }
      });
    } catch (e: unknown) {
      this.error.set(true);
      this.started.set(false);
      this.session.reset();
      this.note.set(errMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  async onFormSubmit(values: Record<string, unknown>): Promise<void> {
    const paymentId = this.session.paymentOrder()?.paymentOrderId;
    if (!paymentId) return;
    this.busy.set(true);
    try {
      this.session.patchAnswers(values);
      await this.driver.submit(paymentId, 'SUBMIT_FORM', values, {
        onOtpPrompt: () => this.journeyUi()?.clearPin()
      });
    } catch (e: unknown) {
      this.note.set(errMessage(e));
      this.error.set(true);
    } finally {
      this.busy.set(false);
    }
  }

  async onOtpSubmit(otp: string): Promise<void> {
    const paymentId = this.session.paymentOrder()?.paymentOrderId;
    if (!paymentId) return;
    this.busy.set(true);
    try {
      await this.driver.submit(paymentId, 'SUBMIT_OTP', { otp }, {
        onOtpPrompt: () => this.journeyUi()?.clearPin()
      });
    } catch (e: unknown) {
      this.note.set(errMessage(e));
      this.error.set(true);
    } finally {
      this.busy.set(false);
    }
  }

  onAbandon(): void {
    const ref = this.session.paymentOrder()?.paymentOrderId;
    this.driver.stopPolling();
    this.session.reset();
    this.started.set(false);
    this.note.set(ref ? `Parcours abandonné (réf. ${ref}).` : 'Parcours abandonné.');
  }

  onDone(): void {
    this.driver.stopPolling();
    this.session.reset();
    this.started.set(false);
    void this.router.navigateByUrl('/app/dashboard');
  }

  onRestart(): void {
    this.driver.stopPolling();
    this.session.reset();
    this.started.set(false);
    this.note.set(null);
    this.error.set(false);
  }
}

function errMessage(e: unknown): string {
  if (e && typeof e === 'object') {
    const err = e as { error?: { message?: string }; message?: string };
    if (err.error?.message) return err.error.message;
    if (err.message) return err.message;
  }
  return 'Échec démarrage produit';
}
