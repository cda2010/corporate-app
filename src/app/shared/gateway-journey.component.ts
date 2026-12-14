import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { JourneySessionService } from '../core/journey/journey-session.service';
import {
  displayHtmlFromIntegrationScreen,
  fieldsFromIntegrationScreen,
  type JourneyField
} from './models/gateway-form.mapper';
import { isShowWhenVisible } from './formio/rf-datasource.util';
import { formatAmount } from './format';

/**
 * Rendu desktop des IntegrationScreen (FORM / OTP / WAIT / RESULT).
 * UI Composants Web.dc.html (corp-form / corp-field / corp-btn).
 */
@Component({
  selector: 'corp-gateway-journey',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="corp-form journey">
      @if (stepType() === 'GATEWAY_FORM' && screen()) {
        <div class="corp-form-head">
          <i class="pi pi-pencil"></i>
          <strong>{{ screen()!.title || 'Saisie' }}</strong>
        </div>
        <div class="corp-form-body">
          @if (screen()!.message) {
            <p class="muted lead">{{ screen()!.message }}</p>
          }
          @if (recapHtml()) {
            <div class="recap" [innerHTML]="recapHtml()"></div>
          }
          <form id="gw-form" class="corp-fields" (ngSubmit)="submitForm()">
            @for (f of fields(); track f.code) {
              @if (isFieldVisible(f)) {
                @switch (f.type) {
                  @case ('CHECKBOX') {
                    <label class="corp-check full">
                      <input
                        type="checkbox"
                        [(ngModel)]="formModel[f.code]"
                        [name]="f.code"
                        (ngModelChange)="onFieldChange()"
                      />
                      {{ f.label }}@if (f.required) { *}
                    </label>
                  }
                  @case ('SELECT') {
                    <label class="corp-field full">
                      <span>{{ f.label }}@if (f.required) { *}</span>
                      <div class="corp-control">
                        <select
                          [(ngModel)]="formModel[f.code]"
                          [name]="f.code"
                          (ngModelChange)="onFieldChange()"
                        >
                          <option value="" disabled>{{ f.placeholder || 'Choisir' }}</option>
                          @for (o of f.options || []; track o.value) {
                            <option [value]="o.value">{{ o.label }}</option>
                          }
                        </select>
                      </div>
                    </label>
                  }
                  @case ('MONEY') {
                    <label class="corp-field full">
                      <span>{{ f.label }}@if (f.required) { *}</span>
                      <div class="corp-control amount">
                        <input
                          type="number"
                          [(ngModel)]="formModel[f.code]"
                          [name]="f.code"
                          [min]="f.min ?? 0"
                          [max]="f.max ?? null"
                          [placeholder]="f.placeholder || '0'"
                          (ngModelChange)="onFieldChange()"
                        />
                        <span class="corp-suffix">XOF</span>
                      </div>
                    </label>
                  }
                  @case ('NUMBER') {
                    <label class="corp-field full">
                      <span>{{ f.label }}@if (f.required) { *}</span>
                      <div class="corp-control">
                        <input
                          type="number"
                          [(ngModel)]="formModel[f.code]"
                          [name]="f.code"
                          [min]="f.min ?? null"
                          [max]="f.max ?? null"
                          [placeholder]="f.placeholder || ''"
                          (ngModelChange)="onFieldChange()"
                        />
                      </div>
                    </label>
                  }
                  @default {
                    <label class="corp-field full">
                      <span>{{ f.label }}@if (f.required) { *}</span>
                      <div class="corp-control">
                        <input
                          [(ngModel)]="formModel[f.code]"
                          [name]="f.code"
                          [type]="f.type === 'PHONE' ? 'tel' : f.type === 'EMAIL' ? 'email' : 'text'"
                          [placeholder]="f.placeholder || ''"
                          (ngModelChange)="onFieldChange()"
                        />
                      </div>
                    </label>
                  }
                }
              }
            }
          </form>
          @if (formError()) {
            <div class="corp-alert err">{{ formError() }}</div>
          }
        </div>
        <div class="corp-form-foot">
          <button
            type="button"
            class="corp-btn ghost"
            [disabled]="busy()"
            (click)="abandon.emit()"
          >
            Abandonner
          </button>
          <span class="spacer"></span>
          <button
            type="submit"
            form="gw-form"
            class="corp-btn primary"
            [disabled]="busy()"
          >
            {{ busy() ? 'Envoi…' : 'Continuer' }}
            <i class="pi pi-arrow-right"></i>
          </button>
        </div>
      } @else if (stepType() === 'PIN') {
        <div class="corp-form-head">
          <i class="pi pi-shield"></i>
          <strong>{{ screen()?.title || 'Confirmation' }}</strong>
        </div>
        <div class="corp-form-body">
          <p class="muted lead">{{ screen()?.message || 'Saisissez le code reçu pour valider.' }}</p>
          <label class="corp-field">
            <span>Code de validation</span>
            <div class="corp-control otp">
              <input
                [(ngModel)]="otp"
                name="otp"
                inputmode="numeric"
                autocomplete="one-time-code"
                [attr.maxlength]="otpLen()"
                placeholder="••••"
              />
            </div>
            <p class="corp-hint">Code à {{ otpLen() }} chiffres</p>
          </label>
          @if (formError()) {
            <div class="corp-alert err">{{ formError() }}</div>
          }
        </div>
        <div class="corp-form-foot">
          <button
            type="button"
            class="corp-btn ghost"
            [disabled]="busy()"
            (click)="abandon.emit()"
          >
            Abandonner
          </button>
          <span class="spacer"></span>
          <button
            type="button"
            class="corp-btn validate"
            [disabled]="busy()"
            (click)="submitOtp()"
          >
            <i class="pi pi-check"></i>
            {{ busy() ? 'Validation…' : 'Valider' }}
          </button>
        </div>
      } @else if (stepType() === 'RESULT') {
        <div class="corp-form-body result">
          @if (isWaiting()) {
            <div class="corp-spinner" aria-hidden="true"></div>
            <h2>{{ screen()?.title || 'Traitement en cours' }}</h2>
            <p class="muted">{{ screen()?.message || 'Veuillez patienter…' }}</p>
          } @else {
            <i
              class="pi result-icon"
              [class.pi-check-circle]="order()?.status === 'SUCCESS'"
              [class.pi-times-circle]="order()?.status === 'FAILED'"
              [class.ok]="order()?.status === 'SUCCESS'"
              [class.err]="order()?.status === 'FAILED'"
            ></i>
            <h2>
              @if (order()?.status === 'SUCCESS') {
                Virement réussi
              } @else if (order()?.status === 'FAILED') {
                Échec du virement
              } @else {
                {{ order()?.status || 'Terminé' }}
              }
            </h2>
            @if (order()?.message) {
              <p class="muted">{{ order()!.message }}</p>
            }
            @if (order()?.amount; as amt) {
              <p class="amount">{{ formatAmount(amt.value, amt.currency) }}</p>
            }
            @if (order()?.paymentOrderId) {
              <p class="ref muted">Réf. {{ order()!.paymentOrderId }}</p>
            }
          }
        </div>
        @if (!isWaiting()) {
          <div class="corp-form-foot">
            <button type="button" class="corp-btn ghost" (click)="restart.emit()">
              Nouveau virement
            </button>
            <span class="spacer"></span>
            <button type="button" class="corp-btn primary" (click)="done.emit()">
              <i class="pi pi-home"></i> Terminer
            </button>
          </div>
        }
      }
    </div>
  `,
  styles: `
    .journey {
      max-width: 640px;
    }
    .lead {
      margin: 0;
      font-size: 13px;
      font-weight: 600;
    }
    .corp-fields {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .corp-check.full {
      margin-top: 4px;
    }
    .recap {
      padding: 12px 14px;
      background: var(--cm-canvas);
      border-radius: 12px;
      border: 1px solid var(--cm-line-soft);
      font-size: 0.9rem;
    }
    .result {
      align-items: center;
      text-align: center;
      padding: 28px 18px;
    }
    .result h2 {
      margin: 12px 0 0;
      font-size: 1.15rem;
      font-weight: 800;
    }
    .result-icon {
      font-size: 2.6rem;
    }
    .result-icon.ok {
      color: var(--cm-ok);
    }
    .result-icon.err {
      color: var(--cm-danger-accent);
    }
    .ref {
      font-size: 0.8rem;
      margin: 0;
    }
    .corp-spinner {
      margin: 0 auto;
    }
  `
})
export class GatewayJourneyComponent {
  readonly busy = input(false);
  readonly formSubmit = output<Record<string, unknown>>();
  readonly otpSubmit = output<string>();
  readonly abandon = output<void>();
  readonly done = output<void>();
  readonly restart = output<void>();

  readonly session = inject(JourneySessionService);
  readonly formError = signal<string | null>(null);
  readonly fields = signal<JourneyField[]>([]);
  /** Incrémenté à chaque saisie pour rafraîchir les champs conditionnels (rfShowWhen). */
  readonly formTick = signal(0);
  formModel: Record<string, unknown> = {};
  otp = '';

  private lastScreenKey = '';

  readonly screen = computed(() => this.session.gatewayScreen());
  readonly order = computed(() => this.session.paymentOrder());
  readonly stepType = computed(() => String(this.session.currentStep()?.type || '').toUpperCase());
  readonly recapHtml = computed(() => displayHtmlFromIntegrationScreen(this.screen()));
  readonly otpLen = computed(() => Number(this.screen()?.otpLength ?? 6) || 6);
  readonly isWaiting = computed(() => {
    const type = String(this.screen()?.type || '').toUpperCase();
    const status = String(this.order()?.status || '').toUpperCase();
    return (
      type === 'WAIT' ||
      type === 'REDIRECT' ||
      status === 'PROCESSING' ||
      (status === 'VALIDATING' && !this.screen())
    );
  });

  readonly formatAmount = formatAmount;

  constructor() {
    effect(() => {
      const screen = this.screen();
      const list = fieldsFromIntegrationScreen(screen);
      this.fields.set(list);
      const key = `${screen?.formKey || ''}|${list.map((f) => f.code).join(',')}`;
      if (key === this.lastScreenKey) return;
      this.lastScreenKey = key;
      const answers = this.session.answers();
      const next: Record<string, unknown> = {};
      for (const f of list) {
        next[f.code] = answers[f.code] != null ? answers[f.code] : '';
      }
      this.formModel = next;
      this.formError.set(null);
    });
  }

  clearPin(): void {
    this.otp = '';
    this.formError.set(null);
  }

  applyDefaults(defaults: Record<string, unknown>): void {
    this.formModel = { ...this.formModel, ...defaults };
    this.formTick.update((n) => n + 1);
  }

  onFieldChange(): void {
    this.formTick.update((n) => n + 1);
  }

  isFieldVisible(f: JourneyField): boolean {
    this.formTick(); // dépendance CD
    return isShowWhenVisible(f.showWhen, this.formModel);
  }

  submitForm(): void {
    this.formError.set(null);
    const values: Record<string, unknown> = {};
    for (const f of this.fields()) {
      if (!this.isFieldVisible(f)) continue;
      const v = this.formModel[f.code];
      if (f.required && (v == null || v === '')) {
        this.formError.set(`Champ requis : ${f.label}`);
        return;
      }
      if (v != null && v !== '') values[f.code] = v;
    }
    this.formSubmit.emit(values);
  }

  submitOtp(): void {
    this.formError.set(null);
    const code = this.otp.trim();
    if (!code) {
      this.formError.set('Saisissez le code');
      return;
    }
    this.otpSubmit.emit(code);
  }
}
