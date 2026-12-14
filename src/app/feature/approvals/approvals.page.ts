import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Toast } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { AuthService } from '../../core/auth/auth.service';
import {
  Payment2ApiClient,
  type GatewayApprovalInboxItem
} from '../../core/api/payment2-api.client';
import { CorpDataTableComponent } from '../../shared/corp-data-table.component';
import { formatAmount, formatDate } from '../../shared/format';

type UnifiedRow = {
  id: string;
  paymentId: string;
  type: string;
  label: string;
  amount: number;
  maker: string;
  createdAt: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  source: 'GATEWAY' | 'LOCAL';
  levelHint?: string;
  paymentStatus?: string;
};

@Component({
  standalone: true,
  imports: [Toast, CorpDataTableComponent, RouterLink],
  providers: [MessageService],
  template: `
    <p-toast />
    <div class="page">
      <corp-data-table
        title="Approbations"
        [subtitle]="countLabel()"
        [(query)]="query"
        [tabs]="tabs()"
        [(activeTab)]="tab"
        [footer]="footerLabel()"
        searchPlaceholder="Rechercher un paiement, un maker…"
      >
        <div class="toolbar-hint">
          <span>
            File payment-2 (<code>/gateway/approvals/inbox</code>). La règle de l'organisation est appliquée par le moteur.
          </span>
          <button type="button" class="corp-btn ghost sm" [disabled]="busy()" (click)="reload()">
            <i class="pi pi-refresh"></i> Actualiser
          </button>
        </div>
        <div
          class="corp-dt-table"
          style="--cols: minmax(220px,2fr) minmax(100px,0.8fr) minmax(100px,0.9fr) minmax(90px,0.8fr) minmax(110px,0.9fr) minmax(110px,0.9fr) minmax(200px,1.1fr)"
        >
          <div class="corp-dt-thead" style="grid-template-columns: var(--cols)">
            <span>Opération</span>
            <span>Type</span>
            <span>Maker</span>
            <span>Circuit</span>
            <span>Statut</span>
            <span class="end">Montant</span>
            <span></span>
          </div>
          @for (row of filtered(); track row.id) {
            <div class="corp-dt-row" style="grid-template-columns: var(--cols)">
              <div class="corp-dt-id">
                <span class="corp-dt-av out"><i class="pi pi-check-square"></i></span>
                <div>
                  <strong>{{ row.label }}</strong>
                  <small>{{ when(row.createdAt) }} · {{ row.source === 'GATEWAY' ? 'Gateway' : 'Local' }}</small>
                </div>
              </div>
              <div>{{ row.type }}</div>
              <div>{{ row.maker }}</div>
              <div>{{ row.levelHint || '—' }}</div>
              <div>
                <span class="corp-pill" [class]="pill(row.status)">{{ statusLabel(row.status) }}</span>
              </div>
              <div class="end amt">{{ fcfa(row.amount) }}</div>
              <div class="corp-dt-acts">
                @if (row.status === 'PENDING' && canCheck()) {
                  <button
                    type="button"
                    class="solid"
                    [disabled]="busy()"
                    (click)="decide(row, 'APPROVE')"
                  >
                    Approuver
                  </button>
                  <button
                    type="button"
                    class="danger"
                    [disabled]="busy()"
                    (click)="decide(row, 'REJECT')"
                  >
                    Rejeter
                  </button>
                }
                @if (row.source === 'GATEWAY' && row.paymentId) {
                  <a class="link" [routerLink]="['/app/history']" [queryParams]="{ q: row.paymentId }">
                    Historique
                  </a>
                }
              </div>
            </div>
          } @empty {
            <div class="corp-dt-empty">
              <i class="pi pi-inbox"></i>
              <strong>Aucune demande</strong>
              <p>
                Les transactions en attente de validation (WAITING_APPROVAL) apparaissent ici pour
                les validateurs.
              </p>
            </div>
          }
        </div>
      </corp-data-table>
    </div>
  `,
  styles: `
    .toolbar-hint {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 0 4px 12px;
      font-size: 12px;
      color: var(--cm-muted);
    }
    .toolbar-hint code {
      font-size: 11px;
    }
    .corp-dt-acts .link {
      font-size: 12px;
      font-weight: 700;
      color: var(--cm-cyan-dark, #0aa);
      text-decoration: none;
      margin-left: 6px;
    }
  `
})
export class ApprovalsPage implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(Payment2ApiClient);
  private readonly messages = inject(MessageService);

  private readonly gatewayRows = signal<UnifiedRow[]>([]);
  readonly query = signal('');
  readonly tab = signal('PENDING');
  readonly busy = signal(false);

  readonly rows = computed(() => this.gatewayRows());

  readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    const tab = this.tab();
    return this.rows().filter((r) => {
      if (tab !== 'ALL' && r.status !== tab) return false;
      if (!q) return true;
      return `${r.label} ${r.maker} ${r.type} ${r.paymentId}`.toLowerCase().includes(q);
    });
  });

  readonly tabs = computed(() => {
    const all = this.rows();
    return [
      { id: 'ALL', label: 'Toutes', count: all.length },
      {
        id: 'PENDING',
        label: 'En attente',
        count: all.filter((r) => r.status === 'PENDING').length
      },
      {
        id: 'APPROVED',
        label: 'Approuvées',
        count: all.filter((r) => r.status === 'APPROVED').length
      },
      {
        id: 'REJECTED',
        label: 'Rejetées',
        count: all.filter((r) => r.status === 'REJECTED').length
      }
    ];
  });

  readonly countLabel = computed(() => {
    const n = this.filtered().length;
    const gw = this.gatewayRows().filter((r) => r.status === 'PENDING').length;
    return `${n} demande${n > 1 ? 's' : ''} · ${gw} gateway · rôle ${this.auth.user()?.role ?? '—'}`;
  });

  readonly footerLabel = computed(
    () => `${this.filtered().length} ligne${this.filtered().length > 1 ? 's' : ''} affichées`
  );

  fcfa = formatAmount;
  when = formatDate;

  ngOnInit(): void {
    void this.reload();
  }

  canCheck(): boolean {
    return this.auth.canApprove();
  }

  async reload(): Promise<void> {
    this.busy.set(true);
    try {
      const inbox = await firstValueFrom(this.api.getApprovalInbox());
      this.gatewayRows.set(inbox.map((i) => this.fromInbox(i)));
    } catch {
      this.gatewayRows.set([]);
      this.messages.add({
        severity: 'warn',
        summary: 'Inbox indisponible',
        detail: 'Impossible de charger /gateway/approvals/inbox'
      });
    } finally {
      this.busy.set(false);
    }
  }

  async decide(row: UnifiedRow, action: 'APPROVE' | 'REJECT'): Promise<void> {
    this.busy.set(true);
    try {
      const screen = await firstValueFrom(
        this.api.decideApproval(row.paymentId, action, {
          comment: action === 'APPROVE' ? 'OK corporate' : 'Rejeté corporate'
        })
      );
      this.gatewayRows.update((list) =>
        list.map((r) =>
          r.id === row.id
            ? {
                ...r,
                status: action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
                paymentStatus: String(screen.meta?.['status'] ?? r.paymentStatus)
              }
            : r
        )
      );
      this.messages.add({
        severity: action === 'APPROVE' ? 'success' : 'warn',
        summary: action === 'APPROVE' ? 'Approuvé' : 'Rejeté',
        detail: `${row.paymentId} · écran ${screen.type}`
      });
      // Recharger l’inbox (niveau suivant peut apparaître pour un autre validateur)
      void this.reload();
    } catch (e: unknown) {
      const err = e as { error?: { message?: string }; message?: string };
      this.messages.add({
        severity: 'error',
        summary: 'Décision refusée',
        detail: err?.error?.message || err?.message || 'Erreur gateway'
      });
    } finally {
      this.busy.set(false);
    }
  }

  pill(status: string): string {
    if (status === 'APPROVED') return 'ok';
    if (status === 'PENDING') return 'warn';
    if (status === 'REJECTED') return 'danger';
    return 'neutral';
  }

  statusLabel(status: string): string {
    if (status === 'APPROVED') return 'Approuvé';
    if (status === 'PENDING') return 'À valider';
    if (status === 'REJECTED') return 'Rejeté';
    return status;
  }

  private fromInbox(i: GatewayApprovalInboxItem): UnifiedRow {
    return {
      id: i.stepInstanceId || i.paymentId,
      paymentId: i.paymentId,
      type: i.profileCode || 'GATEWAY',
      label: i.paymentId,
      amount: Number(i.amount ?? 0),
      maker: i.initiatedBy || '—',
      createdAt: i.createdAt,
      status: 'PENDING',
      source: 'GATEWAY',
      paymentStatus: i.paymentStatus,
      levelHint: `L${i.levelNumber} · ${i.collectedApprovals}/${i.requiredApprovals}${
        i.candidateGroups ? ` · ${i.candidateGroups}` : ''
      }`
    };
  }

}
