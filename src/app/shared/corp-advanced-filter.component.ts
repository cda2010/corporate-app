import { Component, OnInit, computed, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

export type CorpAdvPeriod = 'TODAY' | '7D' | 'MONTH' | 'CUSTOM';

export type CorpAdvStatusKey =
  | 'VALIDATED'
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'REJECTED'
  | 'QR'
  | 'TPE';

export interface CorpAdvEntityOption {
  id: string;
  label: string;
}

export interface CorpAdvFilterCriteria {
  search: string;
  period: CorpAdvPeriod;
  dateFrom: string;
  dateTo: string;
  minAmount: string;
  maxAmount: string;
  entityIds: string[];
  statuses: Record<CorpAdvStatusKey, boolean>;
}

export function emptyCorpAdvCriteria(): CorpAdvFilterCriteria {
  const today = new Date();
  const first = new Date(today.getFullYear(), today.getMonth(), 1);
  return {
    search: '',
    period: 'MONTH',
    dateFrom: toIsoDate(first),
    dateTo: toIsoDate(today),
    minAmount: '',
    maxAmount: '',
    entityIds: [],
    statuses: {
      VALIDATED: false,
      PENDING: false,
      IN_PROGRESS: false,
      REJECTED: false,
      QR: false,
      TPE: false
    }
  };
}

export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const PERIODS: { id: CorpAdvPeriod; label: string }[] = [
  { id: 'TODAY', label: 'Aujourd’hui' },
  { id: '7D', label: '7 jours' },
  { id: 'MONTH', label: 'Ce mois' },
  { id: 'CUSTOM', label: 'Personnalisé' }
];

const STATUS_PILLS: { id: CorpAdvStatusKey; label: string }[] = [
  { id: 'VALIDATED', label: 'Validé' },
  { id: 'PENDING', label: 'À valider' },
  { id: 'IN_PROGRESS', label: 'En cours' },
  { id: 'REJECTED', label: 'Rejeté' },
  { id: 'QR', label: 'QR marchand' },
  { id: 'TPE', label: 'TPE' }
];

/**
 * Recherche avancée — look « Composants Web.dc.html ».
 * Émet `apply` avec les critères ; le parent filtre / appelle l’API.
 */
@Component({
  selector: 'corp-advanced-filter',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="corp-adv">
      <div class="corp-adv-head">
        <i class="pi pi-search"></i>
        <strong>Recherche avancée</strong>
        <button type="button" class="corp-adv-toggle" (click)="open.set(!open())">
          {{ open() ? 'Masquer les critères' : 'Afficher les critères' }}
          <i class="pi" [class.pi-chevron-up]="open()" [class.pi-chevron-down]="!open()"></i>
        </button>
      </div>

      <div class="corp-adv-search-row">
        <label class="corp-control on corp-adv-search">
          <i class="pi pi-search"></i>
          <input
            type="search"
            [ngModel]="draft().search"
            (ngModelChange)="patch({ search: $event })"
            [placeholder]="searchPlaceholder()"
          />
          @if (draft().search) {
            <button type="button" class="corp-adv-clear" (click)="patch({ search: '' })" aria-label="Effacer">
              <i class="pi pi-times"></i>
            </button>
          }
        </label>
        <button type="button" class="corp-dt-btn primary" (click)="doApply()">
          Rechercher
        </button>
      </div>

      @if (open()) {
        <div class="corp-adv-grid">
          <div class="corp-field">
            <span>Période</span>
            <div class="corp-adv-pills">
              @for (p of periods; track p.id) {
                <button
                  type="button"
                  class="corp-chip filter"
                  [class.on]="draft().period === p.id"
                  (click)="pickPeriod(p.id)"
                >
                  {{ p.label }}
                </button>
              }
            </div>
            <div class="corp-adv-dates">
              <label class="corp-control">
                <i class="pi pi-calendar"></i>
                <input
                  type="date"
                  [ngModel]="draft().dateFrom"
                  (ngModelChange)="patch({ dateFrom: $event, period: 'CUSTOM' })"
                />
              </label>
              <label class="corp-control">
                <i class="pi pi-calendar"></i>
                <input
                  type="date"
                  [ngModel]="draft().dateTo"
                  (ngModelChange)="patch({ dateTo: $event, period: 'CUSTOM' })"
                />
              </label>
            </div>
          </div>

          <div class="corp-field">
            <span>Montant (XOF)</span>
            <div class="corp-adv-dates">
              <label class="corp-control">
                <em class="corp-adv-prefix">MIN</em>
                <input
                  type="text"
                  inputmode="numeric"
                  [ngModel]="draft().minAmount"
                  (ngModelChange)="patch({ minAmount: $event })"
                  placeholder="0"
                />
              </label>
              <label class="corp-control">
                <em class="corp-adv-prefix">MAX</em>
                <input
                  type="text"
                  inputmode="numeric"
                  [ngModel]="draft().maxAmount"
                  (ngModelChange)="patch({ maxAmount: $event })"
                  placeholder="5 000 000"
                />
              </label>
            </div>
            <div class="corp-adv-range" aria-hidden="true">
              <div class="corp-adv-range-track" [style.left.%]="rangeLeft()" [style.right.%]="rangeRight()"></div>
              <div class="corp-adv-range-thumb" [style.left.%]="rangeLeft()"></div>
              <div class="corp-adv-range-thumb" [style.left.%]="100 - rangeRight()"></div>
            </div>
          </div>

          <div class="corp-field">
            <span>Entités (multi-sélection)</span>
            <div class="corp-adv-entities">
              @for (id of draft().entityIds; track id) {
                <button type="button" class="corp-chip" (click)="removeEntity(id)">
                  {{ entityLabel(id) }}
                  <i class="pi pi-times"></i>
                </button>
              }
              @if (availableEntities().length) {
                <div class="corp-adv-add-wrap">
                  <button type="button" class="corp-adv-add" (click)="pickerOpen.set(!pickerOpen())">
                    <i class="pi pi-plus"></i> Ajouter
                  </button>
                  @if (pickerOpen()) {
                    <div class="corp-adv-picker">
                      @for (e of availableEntities(); track e.id) {
                        <button type="button" (click)="addEntity(e.id)">{{ e.label }}</button>
                      }
                    </div>
                  }
                </div>
              } @else if (!draft().entityIds.length) {
                <span class="corp-adv-hint-inline">Aucune entité</span>
              }
            </div>
            <div class="corp-adv-hint">Laisser vide pour interroger tout le groupe.</div>
          </div>

          <div class="corp-field">
            <span>Statut &amp; canal</span>
            <div class="corp-adv-pills">
              @for (s of statusPills; track s.id) {
                <button
                  type="button"
                  class="corp-chip filter"
                  [class.on]="draft().statuses[s.id]"
                  (click)="flipStatus(s.id)"
                >
                  <i class="pi pi-check" [style.opacity]="draft().statuses[s.id] ? 1 : 0.25"></i>
                  {{ s.label }}
                </button>
              }
            </div>
          </div>

          <div class="corp-adv-actions">
            <button type="button" class="corp-adv-save" disabled title="Bientôt disponible">
              <i class="pi pi-bookmark"></i>
              Enregistrer cette recherche
            </button>
            <div class="corp-adv-actions-right">
              <button type="button" class="corp-adv-reset" (click)="doReset()">Réinitialiser</button>
              <button type="button" class="corp-dt-btn solid" (click)="doApply()">
                {{ applyLabel() }}
              </button>
            </div>
          </div>
        </div>
      }

      @if (activeChips().length) {
        <div class="corp-adv-active">
          <span class="corp-adv-active-label">Filtres actifs</span>
          @for (c of activeChips(); track c) {
            <span class="corp-adv-active-chip">{{ c }}</span>
          }
        </div>
      }
    </div>
  `
})
export class CorpAdvancedFilterComponent implements OnInit {
  readonly entities = input<CorpAdvEntityOption[]>([]);
  readonly resultCount = input<number | null>(null);
  readonly searchPlaceholder = input(
    'Libellé, référence, bénéficiaire, numéro de compte…'
  );

  /** Panneau critères ouvert. */
  readonly open = model(true);
  /** Critères appliqués (source de vérité parent). */
  readonly criteria = model<CorpAdvFilterCriteria>(emptyCorpAdvCriteria());

  readonly apply = output<CorpAdvFilterCriteria>();
  readonly reset = output<void>();

  readonly periods = PERIODS;
  readonly statusPills = STATUS_PILLS;
  readonly pickerOpen = signal(false);

  /** Brouillon éditable avant apply. */
  readonly draft = signal<CorpAdvFilterCriteria>(emptyCorpAdvCriteria());

  readonly availableEntities = computed(() => {
    const selected = new Set(this.draft().entityIds);
    return this.entities().filter((e) => !selected.has(e.id));
  });

  readonly applyLabel = computed(() => {
    const n = this.resultCount();
    if (n == null) return 'Appliquer les filtres';
    return `Afficher ${n} résultat${n > 1 ? 's' : ''}`;
  });

  readonly activeChips = computed(() => {
    const c = this.criteria();
    const chips: string[] = [];
    const periodLabel = PERIODS.find((p) => p.id === c.period)?.label ?? c.period;
    chips.push(`Période : ${periodLabel}`);
    if (c.minAmount || c.maxAmount) {
      chips.push(`Montant : ${c.minAmount || '0'} – ${c.maxAmount || '∞'}`);
    }
    for (const id of c.entityIds.slice(0, 2)) {
      chips.push(`Entité : ${this.entityLabel(id)}`);
    }
    if (c.entityIds.length > 2) {
      chips.push(`+${c.entityIds.length - 2} entités`);
    }
    const statusOn = STATUS_PILLS.filter((s) => c.statuses[s.id]);
    if (statusOn.length) {
      chips.push(statusOn.map((s) => s.label).join(', '));
    }
    if (c.search.trim()) {
      chips.push(`« ${c.search.trim()} »`);
    }
    return chips;
  });

  ngOnInit(): void {
    this.draft.set(structuredClone(this.criteria()));
  }

  patch(partial: Partial<CorpAdvFilterCriteria>): void {
    this.draft.update((d) => ({ ...d, ...partial }));
  }

  pickPeriod(period: CorpAdvPeriod): void {
    const today = new Date();
    let from = today;
    if (period === 'TODAY') {
      from = today;
    } else if (period === '7D') {
      from = new Date(today);
      from.setDate(from.getDate() - 6);
    } else if (period === 'MONTH') {
      from = new Date(today.getFullYear(), today.getMonth(), 1);
    }
    this.patch({
      period,
      dateFrom: period === 'CUSTOM' ? this.draft().dateFrom : toIsoDate(from),
      dateTo: period === 'CUSTOM' ? this.draft().dateTo : toIsoDate(today)
    });
  }

  flipStatus(key: CorpAdvStatusKey): void {
    this.draft.update((d) => ({
      ...d,
      statuses: { ...d.statuses, [key]: !d.statuses[key] }
    }));
  }

  addEntity(id: string): void {
    this.draft.update((d) =>
      d.entityIds.includes(id) ? d : { ...d, entityIds: [...d.entityIds, id] }
    );
    this.pickerOpen.set(false);
  }

  removeEntity(id: string): void {
    this.draft.update((d) => ({
      ...d,
      entityIds: d.entityIds.filter((x) => x !== id)
    }));
  }

  entityLabel(id: string): string {
    return this.entities().find((e) => e.id === id)?.label ?? id;
  }

  rangeLeft(): number {
    const min = parseAmount(this.draft().minAmount) ?? 0;
    return Math.min(90, Math.max(0, (min / 5_000_000) * 100));
  }

  rangeRight(): number {
    const max = parseAmount(this.draft().maxAmount);
    if (max == null) return 20;
    return Math.min(90, Math.max(0, 100 - (max / 5_000_000) * 100));
  }

  doApply(): void {
    const next = structuredClone(this.draft());
    this.criteria.set(next);
    this.apply.emit(next);
  }

  doReset(): void {
    const empty = emptyCorpAdvCriteria();
    this.draft.set(empty);
    this.criteria.set(empty);
    this.pickerOpen.set(false);
    this.reset.emit();
    this.apply.emit(empty);
  }
}

export function parseAmount(raw: string): number | null {
  if (!raw?.trim()) return null;
  const n = Number(String(raw).replace(/\s/g, '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

/** Helpers de filtrage côté liste (historique, etc.). */
export function matchesAdvPeriod(isoDate: string, c: CorpAdvFilterCriteria): boolean {
  const t = isoDate.slice(0, 10);
  if (!t) return true;
  if (c.dateFrom && t < c.dateFrom) return false;
  if (c.dateTo && t > c.dateTo) return false;
  return true;
}

export function matchesAdvAmount(amount: number, c: CorpAdvFilterCriteria): boolean {
  const abs = Math.abs(amount);
  const min = parseAmount(c.minAmount);
  const max = parseAmount(c.maxAmount);
  if (min != null && abs < min) return false;
  if (max != null && abs > max) return false;
  return true;
}

export function matchesAdvStatus(
  status: string,
  channel: string | undefined,
  c: CorpAdvFilterCriteria
): boolean {
  const active = (Object.keys(c.statuses) as CorpAdvStatusKey[]).filter((k) => c.statuses[k]);
  if (!active.length) return true;
  const s = status.toUpperCase();
  return active.some((k) => {
    if (k === 'VALIDATED') return s.includes('SUCCESS') || s.includes('COMPLETE');
    if (k === 'PENDING') return s.includes('PEND');
    if (k === 'IN_PROGRESS') return s.includes('PROCESS') || s.includes('PROGRESS') || s.includes('RUNNING');
    if (k === 'REJECTED') return /FAIL|REJ/.test(s);
    if (k === 'QR') return (channel ?? '').toUpperCase() === 'QR';
    if (k === 'TPE') return (channel ?? '').toUpperCase() === 'TPE';
    return false;
  });
}
