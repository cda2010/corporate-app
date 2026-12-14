import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  IdentityOfferDto,
  Payment2ApiClient
} from '../api/payment2-api.client';
import type { CorpFeature } from '../catalog/corp-features';

/**
 * Feature id (plugins) → code service du profil d'offre identity.
 * Si le code n'est pas dans l'offre résolue, la feature métier est masquée.
 * Shell (home, services, admin…) reste toujours visible.
 */
const FEATURE_TO_SERVICE: Record<string, string> = {
  transfers: 'ACCOUNT_TRANSFER',
  bills: 'BILL_PAYMENT',
  rtgs: 'RTGS',
  swift: 'SWIFT',
  'paiement-en-masse': 'PAIEMENT_EN_MASSE'
};

const SHELL_IDS = new Set([
  'home',
  'services',
  'approvals',
  'history',
  'statements',
  'documents',
  'beneficiaries',
  'schedules',
  'marketplace',
  'users',
  'org',
  'approval-rules',
  'support'
]);

/** Contexte offre d'offre identity pour filtrer le catalogue corporate. */
@Injectable({ providedIn: 'root' })
export class OfferContextService {
  private readonly api = inject(Payment2ApiClient);

  private readonly offerSignal = signal<IdentityOfferDto | null>(null);
  private readonly loadedSignal = signal(false);

  readonly offer = this.offerSignal.asReadonly();
  readonly loaded = this.loadedSignal.asReadonly();

  readonly serviceCodes = computed(() => {
    const o = this.offerSignal();
    if (!o) return null;
    return new Set(
      (o.services ?? [])
        .filter((s) => s.active !== false)
        .map((s) => s.serviceCode.toUpperCase())
    );
  });

  /** Charge l'offre de l'utilisateur canal ; no-op si pas d'id / erreur. */
  async loadForUser(userId: string | undefined | null): Promise<void> {
    if (!userId) {
      this.offerSignal.set(null);
      this.loadedSignal.set(true);
      return;
    }
    try {
      const offre = await firstValueFrom(this.api.getUserOffer(userId));
      this.offerSignal.set(offre);
    } catch {
      this.offerSignal.set(null);
    } finally {
      this.loadedSignal.set(true);
    }
  }

  clear(): void {
    this.offerSignal.set(null);
    this.loadedSignal.set(false);
  }

  allowsService(code: string): boolean {
    const set = this.serviceCodes();
    if (set == null) return true;
    return set.has(code.toUpperCase());
  }

  /** Filtre les features métier selon l'offre ; shell toujours conservé. */
  filterFeatures(features: CorpFeature[]): CorpFeature[] {
    const set = this.serviceCodes();
    if (set == null) return features;
    return features.filter((f) => {
      if (SHELL_IDS.has(f.id) || f.group === 'Admin' || f.group === 'Pilotage' || f.group === 'Trésorerie') {
        return true;
      }
      const svc = FEATURE_TO_SERVICE[f.id];
      if (!svc) return true;
      return set.has(svc);
    });
  }
}
