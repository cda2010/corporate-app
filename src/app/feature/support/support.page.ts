import { Component, computed, signal } from '@angular/core';
import { ProductStartComponent } from '../../shared/product-start.component';

interface SupportAccRow {
  label: string;
  value: string;
}

interface SupportAccItem {
  id: string;
  icon: string;
  iconTone: 'info' | 'warn' | 'muted' | 'ok';
  title: string;
  meta: string;
  tag: string;
  tagTone: 'ok' | 'warn' | 'muted' | 'info';
  body: string;
  rows: SupportAccRow[];
}

const ITEMS: SupportAccItem[] = [
  {
    id: 'claim',
    icon: 'pi-inbox',
    iconTone: 'info',
    title: 'Ouvrir une réclamation',
    meta: 'Canal dédié entreprises · délai 48 h',
    tag: '48 h',
    tagTone: 'info',
    body: 'Canal dédié entreprises — délai cible 48 h ouvrées. Le bouton ouvre le produit RECLAMATIONS.',
    rows: [
      { label: 'Canal', value: 'Corporate' },
      { label: 'Produit', value: 'RECLAMATIONS' }
    ]
  },
  {
    id: 'contacts',
    icon: 'pi-phone',
    iconTone: 'ok',
    title: 'Contacts',
    meta: 'Hotline et e-mail relation entreprise',
    tag: '2 canaux',
    tagTone: 'ok',
    body: 'Équipe relation entreprise disponible en jours ouvrés.',
    rows: [
      { label: 'Hotline', value: '+226 25 00 00 00' },
      { label: 'Email', value: 'corporate@coris.bank' }
    ]
  },
  {
    id: 'docs',
    icon: 'pi-book',
    iconTone: 'muted',
    title: 'Documentation',
    meta: 'Guides RTGS, SWIFT, dualité maker/checker',
    tag: 'À publier',
    tagTone: 'warn',
    body: 'Guides RTGS, SWIFT, import de fichiers, dualité maker/checker — à publier ici.',
    rows: [
      { label: 'RTGS / SWIFT', value: 'Bientôt' },
      { label: 'Maker / Checker', value: 'Bientôt' }
    ]
  }
];

@Component({
  standalone: true,
  imports: [ProductStartComponent],
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1>Support</h1>
          <p>Aide, réclamations et contacts relation entreprise.</p>
        </div>
      </div>

      <div class="corp-acc">
        <div class="corp-acc-head">
          <i class="pi pi-comments"></i>
          <strong>Aide & contacts</strong>
          <button type="button" class="toggle-all" (click)="toggleAll()">
            {{ allOpen() ? 'Tout replier' : 'Tout déplier' }}
          </button>
        </div>

        @for (item of items; track item.id) {
          <div class="corp-acc-item" [class.open]="isOpen(item.id)">
            <button
              type="button"
              class="corp-acc-trigger"
              (click)="toggle(item.id)"
              [attr.aria-expanded]="isOpen(item.id)"
            >
              <span
                class="corp-acc-icon"
                [class.info]="item.iconTone === 'info'"
                [class.warn]="item.iconTone === 'warn'"
                [class.muted]="item.iconTone === 'muted'"
                [class.ok]="item.iconTone === 'ok'"
              >
                <i class="pi" [class]="item.icon"></i>
              </span>
              <span class="corp-acc-txt">
                <strong>{{ item.title }}</strong>
                <small>{{ item.meta }}</small>
              </span>
              <span
                class="corp-acc-tag"
                [class.info]="item.tagTone === 'info'"
                [class.warn]="item.tagTone === 'warn'"
                [class.muted]="item.tagTone === 'muted'"
                [class.ok]="item.tagTone === 'ok'"
              >{{ item.tag }}</span>
              <i class="pi pi-chevron-down corp-acc-chev"></i>
            </button>
            @if (isOpen(item.id)) {
              <div class="corp-acc-body">
                <p>{{ item.body }}</p>
                @if (item.id === 'claim') {
                  <div style="margin-top: 12px">
                    <corp-product-start
                      title="Réclamation"
                      subtitle="Ticket ouvert par le produit RECLAMATIONS."
                      productCode="RECLAMATIONS"
                      cta="Ouvrir une réclamation"
                    />
                  </div>
                }
                <div class="corp-acc-rows">
                  @for (row of item.rows; track row.label) {
                    <div class="corp-acc-row">
                      <span>{{ row.label }}</span>
                      <strong>{{ row.value }}</strong>
                    </div>
                  }
                </div>
              </div>
            }
          </div>
        }
      </div>
    </div>
  `
})
export class SupportPage {
  readonly items = ITEMS;
  readonly openIds = signal<Record<string, boolean>>({ claim: true });

  readonly allOpen = computed(() => this.items.every((i) => !!this.openIds()[i.id]));

  isOpen(id: string): boolean {
    return !!this.openIds()[id];
  }

  toggle(id: string): void {
    this.openIds.update((m) => ({ ...m, [id]: !m[id] }));
  }

  toggleAll(): void {
    const open = !this.allOpen();
    const next: Record<string, boolean> = {};
    for (const item of this.items) next[item.id] = open;
    this.openIds.set(next);
  }
}
