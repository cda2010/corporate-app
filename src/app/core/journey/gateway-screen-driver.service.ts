import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  hiddenDefaultsFromIntegrationScreen,
  isPassThroughForm,
  screenPaymentId,
  withoutPendingAmount,
  type IntegrationScreen
} from '@payment2/gateway-core';
import { Payment2ApiClient } from '../api/payment2-api.client';
import {
  JourneySessionService,
  type PaymentOrder,
  type PaymentOrderStatus
} from './journey-session.service';

const MAX_DEPTH = 12;
const POLL_RETRY_MS = 3000;

export interface GatewayDriveOptions {
  enrich?: (screen: IntegrationScreen) => IntegrationScreen;
  onOtpPrompt?: () => void;
  onTooDeep?: () => void;
}

/**
 * Pilote les IntegrationScreen de `/api/v1/gateway` sur la session parcours.
 * Même contrat que le mobile — sans EventBus Ionic.
 */
@Injectable({ providedIn: 'root' })
export class GatewayScreenDriverService {
  private readonly api = inject(Payment2ApiClient);
  private readonly session = inject(JourneySessionService);
  private pollTimer: ReturnType<typeof setTimeout> | null = null;

  async submit(
    paymentId: string,
    action: string,
    data: Record<string, unknown> = {},
    opts: GatewayDriveOptions = {}
  ): Promise<void> {
    const screen = await firstValueFrom(this.api.submitGatewayAction(paymentId, action, data));
    await this.drive(screen, opts, 0);
  }

  async drive(screen: IntegrationScreen, opts: GatewayDriveOptions = {}, depth = 0): Promise<void> {
    if (depth > MAX_DEPTH) {
      opts.onTooDeep?.();
      return;
    }

    const paymentId = screenPaymentId(screen) || this.session.paymentOrder()?.paymentOrderId;
    if (paymentId) {
      this.session.paymentOrder.set(this.toOrder(screen, paymentId));
    }

    if (screen.data && typeof screen.data === 'object') {
      this.session.patchAnswers(withoutPendingAmount(screen.data as Record<string, unknown>));
    }

    const type = String(screen.type || '').toUpperCase();

    if (type === 'ENTER_OTP') {
      this.session.setGatewayScreen(screen);
      this.session.goToType('PIN');
      opts.onOtpPrompt?.();
      return;
    }

    if (type === 'SUCCESS' || type === 'FAILURE') {
      this.stopPolling();
      this.session.paymentOrder.set(this.toOrder(screen, paymentId || 'UNKNOWN'));
      this.session.setGatewayScreen(null);
      this.session.goToType('RESULT');
      return;
    }

    if (type === 'FORM' || type === 'DISPLAY_MESSAGE') {
      const hidden = hiddenDefaultsFromIntegrationScreen(screen);
      if (Object.keys(hidden).length) {
        this.session.patchAnswers(hidden);
      }
      const enriched = opts.enrich ? opts.enrich(screen) : screen;
      if (paymentId && isPassThroughForm(enriched)) {
        const next = await firstValueFrom(
          this.api.submitGatewayAction(paymentId, 'SUBMIT_FORM', {})
        );
        await this.drive(next, opts, depth + 1);
        return;
      }
      this.session.setGatewayScreen(enriched);
      this.session.goToType('GATEWAY_FORM');
      return;
    }

    if (type === 'WAIT' || type === 'REDIRECT') {
      this.stopPolling();
      this.session.setGatewayScreen(screen);
      if (type === 'REDIRECT' && screen.url) {
        try {
          window.open(screen.url, '_blank', 'noopener,noreferrer');
        } catch {
          /* popup bloquée */
        }
      }
      this.session.goToType('RESULT');
      if (paymentId) {
        const delaySec = Math.max(1, Number(screen.pollAfterSeconds ?? 2));
        this.pollTimer = setTimeout(() => {
          void this.poll(paymentId, depth, opts);
        }, delaySec * 1000);
      }
      return;
    }

    if (paymentId) {
      this.session.setGatewayScreen(screen);
      this.session.goToType('PIN');
      opts.onOtpPrompt?.();
    }
  }

  stopPolling(): void {
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private async poll(paymentId: string, depth: number, opts: GatewayDriveOptions): Promise<void> {
    try {
      const screen = await firstValueFrom(this.api.getGatewayPayment(paymentId));
      await this.drive(screen, opts, depth + 1);
    } catch {
      this.pollTimer = setTimeout(() => {
        void this.poll(paymentId, depth + 1, opts);
      }, POLL_RETRY_MS);
    }
  }

  private toOrder(screen: IntegrationScreen, paymentId: string): PaymentOrder {
    const type = String(screen.type || '').toUpperCase();
    let status: PaymentOrderStatus = 'VALIDATING';
    if (type === 'SUCCESS') status = 'SUCCESS';
    else if (type === 'FAILURE') status = 'FAILED';
    else if (type === 'ENTER_OTP') status = 'PENDING_AUTHENTICATION';
    else if (type === 'WAIT' || type === 'REDIRECT') status = 'PROCESSING';

    const answers = this.session.answers();
    const amountNum = Number(screen.data?.['amount'] ?? answers['amount']);
    return {
      paymentOrderId: paymentId,
      productCode: text(screen.meta?.['catalogServiceCode']) || text(answers['productCode']),
      journeyCode: text(screen.meta?.['journeyCode']) || text(answers['productJourneyCode']),
      status,
      amount: Number.isFinite(amountNum)
        ? { value: amountNum, currency: text(screen.data?.['currency']) || 'XOF' }
        : undefined,
      createdAt: new Date().toISOString(),
      message: screen.message || undefined
    };
  }
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}
