import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Toast } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { firstValueFrom } from 'rxjs';
import {
  Payment2ApiClient,
  type Beneficiary
} from '../../core/api/payment2-api.client';
import { CorpDataTableComponent } from '../../shared/corp-data-table.component';
import { ProductStartComponent } from '../../shared/product-start.component';

@Component({
  selector: 'corp-beneficiaries',
  standalone: true,
  imports: [
    FormsModule,
    Toast,
    RouterLink,
    CorpDataTableComponent,
    ProductStartComponent
  ],
  providers: [MessageService],
  template: `
    <p-toast />
    <div class="page">
      <corp-data-table
        title="Bénéficiaires"
        [subtitle]="countLabel()"
        [(query)]="query"
        [tabs]="tabs()"
        [(activeTab)]="tab"
        [footer]="footerLabel()"
        searchPlaceholder="Rechercher un libellé, un compte…"
      >
        <a class="corp-dt-btn" routerLink="/app/transfers" dtTools>
          <i class="pi pi-send"></i> Nouveau virement
        </a>
        <button type="button" class="corp-dt-btn" (click)="showProduct.set(true)" dtTools>
          Produit
        </button>
        <button type="button" class="corp-dt-btn primary" (click)="openAdd()" dtTools>
          <i class="pi pi-plus"></i> Ajouter
        </button>

        <div
          class="corp-dt-table"
          style="--cols: minmax(220px,2fr) minmax(120px,1fr) minmax(140px,1.2fr) minmax(100px,0.8fr) minmax(140px,1fr)"
        >
          <div class="corp-dt-thead" style="grid-template-columns: var(--cols)">
            <span>Bénéficiaire</span>
            <span>Réseau</span>
            <span>Compte / téléphone</span>
            <span>Statut</span>
            <span></span>
          </div>
          @for (row of filtered(); track row.id) {
            <div class="corp-dt-row" style="grid-template-columns: var(--cols)">
              <div class="corp-dt-id">
                <span class="corp-dt-av"><i class="pi pi-user"></i></span>
                <div>
                  <strong>{{ row.label }}</strong>
                  <small>{{ row.id }}</small>
                </div>
              </div>
              <div>{{ row.provider }}</div>
              <div>{{ row.accountOrPhone }}</div>
              <div>
                <span class="corp-pill" [class]="row.status === 'ACTIVE' ? 'ok' : 'warn'">
                  {{ row.status === 'ACTIVE' ? 'Actif' : row.status }}
                </span>
              </div>
              <div class="corp-dt-acts">
                <button type="button" class="solid" (click)="openTransfer(row)">
                  <i class="pi pi-send"></i> Virer
                </button>
                <button type="button" class="danger" (click)="remove(row)">
                  <i class="pi pi-trash"></i>
                </button>
              </div>
            </div>
          } @empty {
            <div class="corp-dt-empty">
              <i class="pi pi-users"></i>
              <strong>Aucun bénéficiaire</strong>
              <p>Ajoutez un compte pour préremplir vos virements.</p>
            </div>
          }
        </div>
      </corp-data-table>
      @if (showProduct()) {
        <corp-product-start
          title="Bénéficiaires"
          subtitle="Carnet ouvert par le produit MES_BENEFICIAIRES."
          productCode="MES_BENEFICIAIRES"
          cta="Démarrer le produit"
        />
      }
    </div>

    @if (showAdd) {
      <div class="corp-modal-backdrop" (click)="showAdd = false">
        <div class="corp-modal sm" (click)="$event.stopPropagation()">
          <div class="corp-modal-head">
            <div>
              <strong>Nouveau bénéficiaire</strong>
              <p>Renseignez le compte pour les virements.</p>
            </div>
            <button type="button" class="icon-btn" (click)="showAdd = false">
              <i class="pi pi-times"></i>
            </button>
          </div>
          <div class="corp-fields">
            <label class="corp-field full">
              <span>Libellé</span>
              <div class="corp-control">
                <i class="pi pi-building"></i>
                <input [(ngModel)]="draft.label" placeholder="Ex. SOTRACO SA" />
              </div>
            </label>
            <label class="corp-field full">
              <span>Réseau</span>
              <div class="corp-control">
                <i class="pi pi-globe"></i>
                <select [(ngModel)]="draft.provider">
                  @for (p of providers; track p.value) {
                    <option [value]="p.value">{{ p.label }}</option>
                  }
                </select>
              </div>
            </label>
            <label class="corp-field full">
              <span>Compte / téléphone</span>
              <div class="corp-control">
                <i class="pi pi-credit-card"></i>
                <input [(ngModel)]="draft.accountOrPhone" placeholder="BF00 0000 0000" />
              </div>
            </label>
          </div>
          <div class="corp-modal-actions">
            <button type="button" class="corp-btn ghost" (click)="showAdd = false">Annuler</button>
            <button type="button" class="corp-btn primary" (click)="saveAdd()">
              <i class="pi pi-check"></i> Enregistrer
            </button>
          </div>
        </div>
      </div>
    }
  `
})
export class BeneficiariesPage implements OnInit {
  private readonly api = inject(Payment2ApiClient);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

  readonly rows = signal<Beneficiary[]>([]);
  readonly query = signal('');
  readonly tab = signal('ALL');
  showAdd = false;
  readonly showProduct = signal(false);
  draft = { label: '', provider: 'CORIS_BANK', accountOrPhone: '' };
  providers = [
    { label: 'Coris Bank', value: 'CORIS_BANK' },
    { label: 'Orange Money', value: 'ORANGE_MONEY' },
    { label: 'SWIFT', value: 'SWIFT' }
  ];

  readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    const tab = this.tab();
    return this.rows().filter((r) => {
      if (tab === 'ACTIVE' && r.status !== 'ACTIVE') return false;
      if (tab === 'PENDING' && r.status === 'ACTIVE') return false;
      if (!q) return true;
      return `${r.label} ${r.provider} ${r.accountOrPhone}`.toLowerCase().includes(q);
    });
  });

  readonly tabs = computed(() => {
    const all = this.rows();
    return [
      { id: 'ALL', label: 'Tous', count: all.length },
      {
        id: 'ACTIVE',
        label: 'Actifs',
        count: all.filter((r) => r.status === 'ACTIVE').length
      },
      {
        id: 'PENDING',
        label: 'Autres',
        count: all.filter((r) => r.status !== 'ACTIVE').length
      }
    ];
  });

  readonly countLabel = computed(() => {
    const n = this.filtered().length;
    return `${n} bénéficiaire${n > 1 ? 's' : ''} · carnet payment-2`;
  });

  readonly footerLabel = computed(
    () => `${this.filtered().length} ligne${this.filtered().length > 1 ? 's' : ''} affichées`
  );

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.api.getBeneficiaries().subscribe((list) => this.rows.set(list));
  }

  openAdd(): void {
    this.draft = { label: '', provider: 'CORIS_BANK', accountOrPhone: '' };
    this.showAdd = true;
  }

  async saveAdd(): Promise<void> {
    if (!this.draft.label.trim() || !this.draft.accountOrPhone.trim()) {
      this.messages.add({
        severity: 'warn',
        summary: 'Champs requis',
        detail: 'Libellé et compte / téléphone'
      });
      return;
    }
    try {
      await firstValueFrom(
        this.api.createBeneficiary({
          label: this.draft.label,
          destinationProvider: this.draft.provider,
          accountNumber: this.draft.accountOrPhone,
          phone: this.draft.accountOrPhone
        })
      );
      this.showAdd = false;
      this.reload();
      this.messages.add({ severity: 'success', summary: 'Bénéficiaire ajouté' });
    } catch {
      this.messages.add({
        severity: 'error',
        summary: 'Impossible d’ajouter',
        detail: 'API indisponible — vérifiez payment-2'
      });
    }
  }

  openTransfer(row: Beneficiary): void {
    void this.router.navigate(['/app/transfers'], {
      queryParams: { beneficiaryId: row.id }
    });
  }

  async remove(row: Beneficiary): Promise<void> {
    if (!confirm(`Supprimer ${row.label} ?`)) return;
    try {
      await firstValueFrom(this.api.deleteBeneficiary(row.id));
      this.reload();
    } catch {
      this.rows.update((list) => list.filter((b) => b.id !== row.id));
    }
  }
}
