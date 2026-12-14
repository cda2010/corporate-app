import { Injectable, computed, signal } from '@angular/core';
import type { IntegrationScreen } from '../../shared/models/gateway.models';

export interface JourneyStep {
  code: string;
  type: string;
  title: string;
}

export type PaymentOrderStatus =
  | 'VALIDATING'
  | 'PENDING_AUTHENTICATION'
  | 'PROCESSING'
  | 'SUCCESS'
  | 'FAILED'
  | string;

export interface PaymentOrder {
  paymentOrderId: string;
  productCode?: string;
  journeyCode?: string;
  status: PaymentOrderStatus;
  amount?: { value: number; currency: string };
  createdAt: string;
  message?: string;
}

export interface ProductJourney {
  productCode: string;
  name: string;
  journeyCode: string;
  version: number;
  steps: JourneyStep[];
}

@Injectable({ providedIn: 'root' })
export class JourneySessionService {
  readonly journey = signal<ProductJourney | null>(null);
  readonly stepIndex = signal(0);
  readonly answers = signal<Record<string, unknown>>({});
  readonly paymentOrder = signal<PaymentOrder | null>(null);
  readonly attemptId = signal<string | null>(null);
  readonly gatewayScreen = signal<IntegrationScreen | null>(null);

  readonly currentStep = computed<JourneyStep | null>(() => {
    const j = this.journey();
    if (!j) return null;
    return j.steps[this.stepIndex()] ?? null;
  });

  start(journey: ProductJourney, attemptId: string): void {
    this.journey.set(journey);
    this.stepIndex.set(0);
    this.answers.set({});
    this.paymentOrder.set(null);
    this.attemptId.set(attemptId);
    this.gatewayScreen.set(null);
  }

  patchAnswers(partial: Record<string, unknown>): void {
    this.answers.update((a) => ({ ...a, ...partial }));
  }

  reset(): void {
    this.journey.set(null);
    this.stepIndex.set(0);
    this.answers.set({});
    this.paymentOrder.set(null);
    this.attemptId.set(null);
    this.gatewayScreen.set(null);
  }

  goToType(type: string): boolean {
    const j = this.journey();
    if (!j) return false;
    const idx = j.steps.findIndex((s) => String(s.type).toUpperCase() === type.toUpperCase());
    if (idx < 0) return false;
    this.stepIndex.set(idx);
    return true;
  }

  setGatewayScreen(screen: IntegrationScreen | null): void {
    this.gatewayScreen.set(screen);
  }
}
