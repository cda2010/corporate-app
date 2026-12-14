import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { Payment2ApiClient, type TxRow } from '../../core/api/payment2-api.client';
import { quickActions, servicesByGroup } from '../../core/catalog/corp-features';
import { OfferContextService } from '../../core/offer/offer-context.service';
import { formatAmount, formatDate } from '../../shared/format';

/**
 * Accueil web — composition desktop (réf. Web Particulier) :
 * KPIs + graphique / actions rapides + table opérations.
 * Les tuiles et actions viennent du catalogue (principe mobile adapté au web).
 */
@Component({
  selector: 'corp-dashboard',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="dash">
      <div class="kpis">
        @for (k of kpis(); track k.label) {
          <div class="kpi">
            <div class="kpi-top">
              <div class="kpi-label">{{ k.label }}</div>
              <i [class]="k.icon"></i>
            </div>
            <div class="kpi-value">{{ k.value }}</div>
            <div class="kpi-trend" [style.color]="k.trendColor">{{ k.trend }}</div>
          </div>
        }
      </div>

      <div class="mid">
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Mouvements des 14 derniers jours</div>
              <div class="card-sub">Entrées et sorties, tous comptes confondus</div>
            </div>
            <button type="button" class="link">Exporter</button>
          </div>
          <div class="chart">
            @for (c of chart; track c.day) {
              <div class="bar-col">
                <div class="bar" [style.height.%]="c.height" [class.hi]="c.hi"></div>
                <div class="day">{{ c.day }}</div>
              </div>
            }
          </div>
        </div>

        <div class="card">
          <div class="card-title">Actions rapides</div>
          <div class="qa-list">
            @for (q of quick(); track q.id) {
              <a class="qa" [routerLink]="q.route">
                <span class="qa-ico" [class.accent]="q.quickAccent"><i [class]="q.icon"></i></span>
                <span class="qa-txt">
                  <span class="qa-label">{{ q.label }}</span>
                  <span class="qa-sub">{{ q.sub }}</span>
                </span>
                <i class="pi pi-chevron-right chev"></i>
              </a>
            }
          </div>
        </div>
      </div>

      <div class="card tiles-card">
        <div class="card-head">
          <div>
            <div class="card-title">Services fréquents</div>
            <div class="card-sub">Raccourcis organisés par domaine</div>
          </div>
          <a class="link" routerLink="/app/services">Catalogue complet</a>
        </div>
        @for (g of homeGroups(); track g.meta.title) {
          <div class="home-group">
            <div class="home-group-label">
              <i [class]="g.meta.icon"></i>
              {{ g.meta.title }}
            </div>
            <div class="tiles">
              @for (s of g.items; track s.id) {
                <a class="tile" [routerLink]="s.route">
                  <span class="tile-ico" [attr.data-tone]="g.meta.tone"
                    ><i [class]="s.icon"></i
                  ></span>
                  <strong>{{ s.label }}</strong>
                  <small>{{ s.sub }}</small>
                </a>
              }
            </div>
          </div>
        }
      </div>

      <div class="card tx-card">
        <div class="card-head pad">
          <div class="card-title">Dernières opérations</div>
          <a class="link" routerLink="/app/history">Tout l'historique</a>
        </div>
        <div class="tx-head">
          <div>Opération</div>
          <div>Produit</div>
          <div>Date</div>
          <div>Montant</div>
          <div>Statut</div>
        </div>
        @for (t of tx(); track t.id || t.label) {
          <div class="tx-row">
            <div class="tx-op">
              <span class="tx-ico" [class.in]="t.amount > 0">
                <i [class]="t.amount > 0 ? 'pi pi-arrow-down' : 'pi pi-arrow-up'"></i>
              </span>
              <span>
                <span class="tx-name">{{ t.label }}</span>
                <span class="tx-ref">{{ t.id }}</span>
              </span>
            </div>
            <div class="tx-cell">{{ t.product || '—' }}</div>
            <div class="tx-cell muted">{{ when(t.at) }}</div>
            <div class="tx-amt" [class.in]="t.amount > 0">{{ fcfa(t.amount, t.currency) }}</div>
            <div>
              <span class="badge" [attr.data-sev]="sev(t.status)">{{ t.status }}</span>
            </div>
          </div>
        } @empty {
          <div class="empty">Aucune opération récente</div>
        }
      </div>
    </div>
  `,
  styles: `
    .dash {
      padding: 24px 28px 40px;
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 14px;
    }
    .kpi {
      background: #fff;
      border-radius: 16px;
      padding: 18px;
      border: 1px solid var(--cm-line);
    }
    .kpi-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .kpi-label {
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.07em;
      text-transform: uppercase;
      color: var(--cm-label);
    }
    .kpi-top i {
      color: var(--cm-cyan-dark);
    }
    .kpi-value {
      font-size: 26px;
      font-weight: 800;
      letter-spacing: -0.03em;
      margin-top: 8px;
      font-variant-numeric: tabular-nums;
    }
    .kpi-trend {
      font-size: 11.5px;
      font-weight: 700;
      margin-top: 4px;
    }
    .mid {
      display: grid;
      grid-template-columns: 1.4fr 1fr;
      gap: 14px;
      margin-top: 14px;
    }
    @media (max-width: 960px) {
      .mid {
        grid-template-columns: 1fr;
      }
    }
    .card {
      background: #fff;
      border-radius: 16px;
      padding: 18px;
      border: 1px solid var(--cm-line);
      min-width: 0;
    }
    .card-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
    }
    .card-head.pad {
      padding-bottom: 12px;
    }
    .card-title {
      font-size: 15px;
      font-weight: 800;
      letter-spacing: -0.01em;
    }
    .card-sub {
      font-size: 12px;
      font-weight: 500;
      color: var(--cm-muted);
      margin-top: 3px;
    }
    .link {
      border: 0;
      background: transparent;
      font: inherit;
      font-size: 12.5px;
      font-weight: 800;
      color: var(--cm-cyan-dark);
      cursor: pointer;
      text-decoration: none;
    }
    .chart {
      display: flex;
      align-items: flex-end;
      gap: 6px;
      height: 180px;
      margin-top: 20px;
    }
    .bar-col {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 7px;
      min-width: 0;
      height: 100%;
      justify-content: flex-end;
    }
    .bar {
      width: 100%;
      border-radius: 6px 6px 0 0;
      background: #cde8f7;
      min-height: 8px;
    }
    .bar.hi {
      background: var(--cm-cyan);
    }
    .day {
      font-size: 9.5px;
      font-weight: 700;
      color: #94a5b1;
    }
    .qa-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 14px;
    }
    .qa {
      display: flex;
      align-items: center;
      gap: 11px;
      padding: 12px 13px;
      border-radius: 13px;
      background: var(--cm-canvas);
      min-height: 44px;
      text-decoration: none;
      color: inherit;
    }
    .qa:hover {
      background: #e7f1f9;
    }
    .qa-ico {
      width: 36px;
      height: 36px;
      border-radius: 11px;
      background: #fff;
      display: grid;
      place-items: center;
      flex: none;
      color: var(--cm-ink);
      border: 1px solid var(--cm-line);
    }
    .qa-ico.accent {
      background: var(--cm-cyan);
      border-color: var(--cm-cyan);
    }
    .qa-txt {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .qa-label {
      font-size: 13.5px;
      font-weight: 800;
    }
    .qa-sub {
      font-size: 11px;
      font-weight: 500;
      color: var(--cm-label);
      margin-top: 2px;
    }
    .chev {
      color: #bccbd6;
    }
    .tiles-card {
      margin-top: 14px;
    }
    .home-group {
      margin-top: 16px;
    }
    .home-group:first-of-type {
      margin-top: 14px;
    }
    .home-group-label {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.07em;
      text-transform: uppercase;
      color: var(--cm-label);
      margin-bottom: 8px;
    }
    .tiles {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
      gap: 10px;
    }
    .tile {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
      padding: 14px;
      border-radius: 14px;
      background: var(--cm-canvas);
      text-decoration: none;
      color: inherit;
      font-size: 13px;
      font-weight: 800;
      min-height: 108px;
    }
    .tile:hover {
      background: #e7f1f9;
    }
    .tile small {
      font-size: 11px;
      font-weight: 500;
      color: var(--cm-muted);
      line-height: 1.35;
    }
    .tile-ico {
      width: 36px;
      height: 36px;
      border-radius: 11px;
      background: #fff;
      border: 1px solid var(--cm-line);
      color: var(--cm-cyan-dark);
      display: grid;
      place-items: center;
    }
    .tile-ico[data-tone='cyan'] {
      background: #e5f6fd;
      border-color: #c5eaf8;
      color: var(--cm-cyan-dark);
    }
    .tile-ico[data-tone='blue'] {
      background: #e8f0f8;
      border-color: #c9d9ea;
      color: var(--cm-blue);
    }
    .tile-ico[data-tone='ok'] {
      background: #e8f7f0;
      border-color: #c5e8d6;
      color: var(--cm-ok);
    }
    .tile-ico[data-tone='warn'] {
      background: #fff6d6;
      border-color: #f2d98a;
      color: var(--cm-warn);
    }
    .tile-ico[data-tone='ink'] {
      background: #eef2f5;
      color: var(--cm-ink);
    }
    .tx-card {
      margin-top: 14px;
      padding: 18px 0 0;
      overflow-x: auto;
    }
    .tx-card .card-head {
      padding-left: 18px;
      padding-right: 18px;
    }
    .tx-head,
    .tx-row {
      display: grid;
      grid-template-columns:
        minmax(190px, 2fr) minmax(110px, 1.4fr) minmax(90px, 1fr) minmax(100px, 1fr)
        minmax(90px, 0.9fr);
      gap: 12px;
      align-items: center;
      padding: 13px 18px;
      min-width: 640px;
    }
    .tx-head {
      padding-top: 10px;
      padding-bottom: 10px;
      background: #f8fbfd;
      border-top: 1px solid var(--cm-line-soft);
      border-bottom: 1px solid var(--cm-line-soft);
      font-size: 10.5px;
      font-weight: 800;
      letter-spacing: 0.07em;
      text-transform: uppercase;
      color: var(--cm-label);
    }
    .tx-row {
      border-bottom: 1px solid #f3f7fa;
    }
    .tx-row:hover {
      background: #f8fbfd;
    }
    .tx-op {
      display: flex;
      align-items: center;
      gap: 11px;
      min-width: 0;
    }
    .tx-ico {
      width: 36px;
      height: 36px;
      border-radius: 11px;
      background: #eef6fb;
      color: var(--cm-cyan-dark);
      display: grid;
      place-items: center;
      flex: none;
    }
    .tx-ico.in {
      background: #e8f7f0;
      color: var(--cm-ok);
    }
    .tx-name {
      display: block;
      font-size: 13.5px;
      font-weight: 700;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .tx-ref {
      display: block;
      font-size: 11px;
      font-weight: 500;
      color: var(--cm-label);
      margin-top: 2px;
    }
    .tx-cell {
      font-size: 12.5px;
      font-weight: 600;
      color: var(--cm-body);
    }
    .tx-cell.muted {
      color: var(--cm-muted);
    }
    .tx-amt {
      font-size: 13.5px;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }
    .tx-amt.in {
      color: var(--cm-ok);
    }
    .badge {
      display: inline-block;
      font-size: 10.5px;
      font-weight: 800;
      padding: 4px 9px;
      border-radius: 99px;
      background: #eef2f5;
      color: var(--cm-body);
    }
    .badge[data-sev='success'] {
      background: #e8f7f0;
      color: var(--cm-ok);
    }
    .badge[data-sev='warn'] {
      background: #fff6d6;
      color: var(--cm-warn);
    }
    .badge[data-sev='danger'] {
      background: #fef3f2;
      color: #b42318;
    }
    .empty {
      padding: 24px 18px;
      color: var(--cm-muted);
      font-size: 13px;
      font-weight: 600;
    }
  `
})
export class DashboardPage implements OnInit {
  private readonly api = inject(Payment2ApiClient);
  private readonly auth = inject(AuthService);
  private readonly offer = inject(OfferContextService);

  readonly tx = signal<TxRow[]>([]);
  readonly kpis = signal<
    { label: string; value: string; icon: string; trend: string; trendColor: string }[]
  >([]);

  readonly quick = computed(() => this.offer.filterFeatures(quickActions()));
  readonly homeGroups = computed(() => {
    this.offer.offer();
    this.offer.loaded();
    return servicesByGroup()
      .map((g) => ({
        ...g,
        items: this.offer.filterFeatures(g.items.filter((i) => i.showOnHome))
      }))
      .filter((g) => g.items.length > 0);
  });

  readonly chart = [42, 58, 31, 66, 74, 49, 88, 61, 95, 52, 70, 84, 46, 78].map((h, i) => ({
    height: h,
    day: String(6 + i).padStart(2, '0'),
    hi: i === 8
  }));

  ngOnInit(): void {
    this.api.getAccounts().subscribe((a) => {
      const total = a.reduce((s, x) => s + (x.balance || 0), 0);
      const cur = a[0]?.currency || 'XOF';
      this.kpis.set([
        {
          label: 'Solde consolidé',
          value: formatAmount(total, cur),
          icon: 'pi pi-wallet',
          trend: `${a.length} compte${a.length > 1 ? 's' : ''} · ${this.auth.user()?.company ?? ''}`,
          trendColor: '#7C8B96'
        },
        {
          label: 'À approuver',
          value: '—',
          icon: 'pi pi-check-square',
          trend: 'File maker / checker',
          trendColor: '#8A6A00'
        },
        {
          label: 'Comptes actifs',
          value: String(a.length),
          icon: 'pi pi-building',
          trend: a[0]?.name || '—',
          trendColor: '#0E8F63'
        },
        {
          label: 'Factures à régler',
          value: '—',
          icon: 'pi pi-file',
          trend: 'Échéances du mois',
          trendColor: '#7C8B96'
        }
      ]);
    });
    this.api.getTransactions(0, 6).subscribe((p) => this.tx.set(p.items.slice(0, 6)));
  }

  fcfa = formatAmount;
  when = formatDate;

  sev(status: string): 'success' | 'warn' | 'danger' | 'info' {
    const s = status.toUpperCase();
    if (s.includes('SUCCESS') || s === 'OK' || s.includes('VALID')) return 'success';
    if (s.includes('PEND')) return 'warn';
    if (s.includes('FAIL') || s.includes('REJ')) return 'danger';
    return 'info';
  }
}
