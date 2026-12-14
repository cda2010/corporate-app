import { Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs/operators';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthService } from '../core/auth/auth.service';
import { featureMeta, navFeatures } from '../core/catalog/corp-features';
import { OfferContextService } from '../core/offer/offer-context.service';
import { OrgTreeService } from '../core/org/org-tree.service';
import { FormsModule } from '@angular/forms';

/** Shell web : sidebar + topbar toujours présentes (chrome desktop). */
@Component({
  selector: 'corp-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FormsModule],
  template: `
    <div class="shell">
      <aside class="sidebar">
        <a class="brand" routerLink="/app/dashboard" aria-label="Coris Money">
          <img src="/logo.png" alt="Coris Money" width="36" height="36" />
          <span class="brand-name">Coris <em>Money</em></span>
        </a>

        <nav class="nav-list">
          @for (item of items(); track item.route) {
            <a
              class="nav"
              [routerLink]="item.route"
              routerLinkActive="on"
              [routerLinkActiveOptions]="{ exact: item.route === '/app/dashboard' }"
            >
              <i [class]="item.icon"></i>
              <span>{{ item.label }}</span>
            </a>
          }
        </nav>

        <div class="holder">
          <div class="holder-label">Périmètre</div>
          <select
            class="org-select"
            [ngModel]="org.selectedId()"
            (ngModelChange)="org.select($event)"
          >
            @for (row of org.visibleRows(); track row.node.id) {
              <option [value]="row.node.id">
                {{ indent(row.depth) }}{{ row.node.name }}
              </option>
            }
          </select>
          <div class="holder-meta">{{ org.selected().type }} · {{ org.selected().id }}</div>
          <div class="holder-user">
            {{ org.activeUser()?.role || auth.user()?.role }} ·
            {{ org.activeUser()?.name || auth.user()?.displayName }}
          </div>
          <button type="button" class="logout" (click)="auth.logout()">
            <i class="pi pi-sign-out"></i>
            Se déconnecter
          </button>
        </div>
      </aside>

      <div class="main">
        <header class="topbar">
          <div class="titles">
            <div class="page-title">{{ meta()[0] }}</div>
            <div class="page-sub">{{ meta()[1] }}</div>
          </div>

          <div class="search">
            <i class="pi pi-search"></i>
            <input
              type="search"
              [value]="search()"
              (input)="search.set($any($event.target).value)"
              placeholder="Rechercher une opération, un bénéficiaire"
            />
          </div>

          <button type="button" class="bell" aria-label="Notifications">
            <i class="pi pi-bell"></i>
            <span class="dot"></span>
          </button>

          <div class="user">
            <div class="avatar">{{ initials() }}</div>
            <div class="user-meta">
              <div class="user-name">{{ auth.user()?.displayName }}</div>
              <div class="user-role">Compte entreprise</div>
            </div>
          </div>
        </header>

        <main class="content">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
  styles: `
    .shell {
      min-height: 100vh;
      display: flex;
      background: var(--cm-canvas);
      color: var(--cm-ink);
    }
    .sidebar {
      width: 250px;
      flex: none;
      min-height: 100vh;
      position: sticky;
      top: 0;
      height: 100vh;
      display: flex;
      flex-direction: column;
      padding: 22px 14px;
      color: #fff;
      background: #0079b8;
      background-image: linear-gradient(176deg, #0079b8 0%, #005c88 52%, #00456a 100%);
    }
    .brand {
      align-self: flex-start;
      height: 48px;
      display: inline-flex;
      align-items: center;
      gap: 10px;
      background: transparent;
      color: #fff;
      padding: 0;
      margin: 4px 6px 22px;
      text-decoration: none;
    }
    .brand img {
      width: 40px;
      height: 40px;
      border-radius: 0;
      object-fit: contain;
      display: block;
      background: transparent;
    }
    .brand-name {
      font-size: 1.05rem;
      font-weight: 800;
      letter-spacing: -0.03em;
      white-space: nowrap;
      color: #fff;
    }
    .brand-name em {
      font-style: normal;
      color: #ffdd00;
    }
    .nav-list {
      display: flex;
      flex-direction: column;
      gap: 3px;
      overflow: auto;
      flex: 1;
      min-height: 0;
    }
    .nav {
      display: flex;
      align-items: center;
      gap: 11px;
      padding: 11px 12px;
      border-radius: 12px;
      min-height: 44px;
      color: #dceef8;
      text-decoration: none;
      font-size: 13.5px;
      font-weight: 600;
    }
    .nav i {
      width: 1.25rem;
      text-align: center;
    }
    .nav:hover {
      background: rgba(255, 255, 255, 0.1);
    }
    .nav.on {
      background: rgba(255, 255, 255, 0.18);
      color: #fff;
      font-weight: 800;
    }
    .holder {
      margin-top: auto;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.12);
      padding: 13px;
    }
    .holder-label {
      font-size: 10.5px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #dceef8;
    }
    .org-select {
      width: 100%;
      margin-top: 8px;
      height: 38px;
      border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.22);
      background: rgba(0, 0, 0, 0.15);
      color: #fff;
      font: inherit;
      font-size: 13px;
      font-weight: 700;
      padding: 0 10px;
      outline: none;
    }
    .org-select option {
      color: var(--cm-ink);
      background: #fff;
    }
    .holder-name {
      font-size: 14px;
      font-weight: 800;
      margin-top: 4px;
    }
    .holder-meta {
      font-size: 11.5px;
      font-weight: 600;
      color: #dceef8;
      margin-top: 2px;
    }
    .holder-user {
      margin-top: 8px;
      font-size: 11px;
      font-weight: 600;
      color: #a9d5ec;
    }
    .logout {
      display: flex;
      align-items: center;
      gap: 7px;
      margin-top: 11px;
      padding-top: 11px;
      border: 0;
      border-top: 1px solid rgba(255, 255, 255, 0.18);
      background: transparent;
      color: #fff;
      font: inherit;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
      min-height: 36px;
      width: 100%;
      text-align: left;
    }
    .logout i {
      color: var(--cm-yellow);
    }
    .main {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .topbar {
      display: flex;
      align-items: center;
      gap: 18px;
      padding: 18px 28px;
      background: #fff;
      border-bottom: 1px solid var(--cm-line);
      position: sticky;
      top: 0;
      z-index: 20;
    }
    .titles {
      min-width: 0;
    }
    .page-title {
      font-size: 19px;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .page-sub {
      font-size: 12.5px;
      font-weight: 500;
      color: var(--cm-muted);
      margin-top: 2px;
    }
    .search {
      flex: 1;
      max-width: 340px;
      margin-left: auto;
      height: 42px;
      border-radius: 12px;
      background: var(--cm-canvas);
      display: flex;
      align-items: center;
      gap: 9px;
      padding: 0 13px;
    }
    .search i {
      color: var(--cm-muted);
    }
    .search input {
      flex: 1;
      border: 0;
      outline: none;
      background: transparent;
      font: inherit;
      font-size: 13.5px;
      font-weight: 600;
      color: var(--cm-ink);
      min-width: 0;
    }
    .bell {
      position: relative;
      width: 42px;
      height: 42px;
      border-radius: 12px;
      background: var(--cm-canvas);
      border: 0;
      display: grid;
      place-items: center;
      cursor: pointer;
      color: var(--cm-ink);
      flex: none;
    }
    .dot {
      position: absolute;
      top: 9px;
      right: 10px;
      width: 8px;
      height: 8px;
      border-radius: 4px;
      background: var(--cm-cyan);
      border: 1.5px solid #fff;
    }
    .user {
      display: flex;
      align-items: center;
      gap: 10px;
      flex: none;
    }
    .avatar {
      width: 40px;
      height: 40px;
      border-radius: 20px;
      background: var(--cm-yellow);
      display: grid;
      place-items: center;
      font-size: 13.5px;
      font-weight: 800;
      color: var(--cm-ink);
    }
    .user-name {
      font-size: 13px;
      font-weight: 800;
      white-space: nowrap;
    }
    .user-role {
      font-size: 11px;
      font-weight: 600;
      color: var(--cm-muted);
    }
    .content {
      flex: 1;
      min-height: 0;
      overflow: auto;
    }
    @media (max-width: 960px) {
      .sidebar {
        display: none;
      }
      .search {
        display: none;
      }
    }
  `
})
export class ShellComponent {
  readonly auth = inject(AuthService);
  readonly org = inject(OrgTreeService);
  private readonly offer = inject(OfferContextService);
  private readonly router = inject(Router);

  /** Nav filtrée selon l'offre identity (quand chargée). */
  readonly items = computed(() => {
    this.offer.offer();
    this.offer.loaded();
    return this.offer.filterFeatures(navFeatures());
  });
  readonly search = signal('');

  private readonly url = toSignal(
    this.router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd)),
    { initialValue: null }
  );

  readonly meta = computed(() => {
    this.url();
    return featureMeta(this.router.url.split('?')[0]);
  });

  indent(depth: number): string {
    return depth > 0 ? `${'· '.repeat(depth)}` : '';
  }

  initials(): string {
    const n = this.auth.user()?.displayName ?? 'CC';
    return n
      .split(/\s+/)
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }
}
