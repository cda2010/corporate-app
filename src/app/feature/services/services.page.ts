import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  CORP_GROUP_ORDER,
  featuredServices,
  servicesByGroup,
  type CorpFeature,
  type CorpFeatureGroup
} from '../../core/catalog/corp-features';
import { OfferContextService } from '../../core/offer/offer-context.service';

/**
 * Hub Services — présentation web corporate :
 * rail catégories · à la une · grilles par domaine.
 */
@Component({
  selector: 'corp-services',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="page">
      <div class="toolbar">
        <div class="search">
          <i class="pi pi-search"></i>
          <input
            type="search"
            [value]="q()"
            (input)="q.set($any($event.target).value)"
            placeholder="Rechercher un service (virement, facture, RTGS…)"
          />
        </div>
        <div class="count">{{ resultCount() }} service{{ resultCount() > 1 ? 's' : '' }}</div>
      </div>

      <div class="layout">
        <aside class="rail">
          <button
            type="button"
            class="rail-item"
            [class.on]="activeGroup() === 'ALL'"
            (click)="activeGroup.set('ALL')"
          >
            <span class="rail-ico tone-cyan"><i class="pi pi-th-large"></i></span>
            <span>
              <strong>Tous</strong>
              <small>Catalogue complet</small>
            </span>
          </button>
          @for (g of groups(); track g.meta.title) {
            <button
              type="button"
              class="rail-item"
              [class.on]="activeGroup() === g.meta.title"
              (click)="activeGroup.set(g.meta.title)"
            >
              <span class="rail-ico" [attr.data-tone]="g.meta.tone"
                ><i [class]="g.meta.icon"></i
              ></span>
              <span>
                <strong>{{ g.meta.title }}</strong>
                <small>{{ g.items.length }} service{{ g.items.length > 1 ? 's' : '' }}</small>
              </span>
            </button>
          }
        </aside>

        <div class="main">
          @if (showFeatured()) {
            <section class="featured">
              <div class="sec-head">
                <div>
                  <h2>À la une</h2>
                  <p>Opérations les plus utilisées au quotidien</p>
                </div>
              </div>
              <div class="featured-grid">
                @for (item of featured(); track item.id) {
                  <a class="feat" [routerLink]="item.route" [class.accent]="item.quickAccent">
                    <span class="feat-ico"><i [class]="item.icon"></i></span>
                    <span class="feat-body">
                      <strong>{{ item.label }}</strong>
                      <small>{{ item.sub }}</small>
                      <span class="tag">{{ item.group }}</span>
                    </span>
                    <i class="pi pi-arrow-right chev"></i>
                  </a>
                }
              </div>
            </section>
          }

          @for (g of visibleGroups(); track g.meta.title) {
            <section class="group" [attr.id]="'grp-' + g.meta.title">
              <div class="group-head">
                <span class="group-ico" [attr.data-tone]="g.meta.tone"
                  ><i [class]="g.meta.icon"></i
                ></span>
                <div>
                  <h2>{{ g.meta.title }}</h2>
                  <p>{{ g.meta.blurb }}</p>
                </div>
                <span class="badge">{{ g.items.length }}</span>
              </div>
              <div class="grid">
                @for (item of g.items; track item.id) {
                  <a class="card" [routerLink]="item.route">
                    <span class="ico" [attr.data-tone]="g.meta.tone"
                      ><i [class]="item.icon"></i
                    ></span>
                    <span class="txt">
                      <strong>{{ item.label }}</strong>
                      <small>{{ item.sub }}</small>
                    </span>
                    <i class="pi pi-chevron-right chev"></i>
                  </a>
                }
              </div>
            </section>
          } @empty {
            <div class="empty">
              <i class="pi pi-search"></i>
              <strong>Aucun service trouvé</strong>
              <p>Essayez un autre mot-clé ou réinitialisez le filtre.</p>
              <button type="button" class="reset" (click)="resetFilters()">Réinitialiser</button>
            </div>
          }
        </div>
      </div>
    </div>
  `,
  styles: `
    .page {
      padding: 20px 28px 48px;
    }
    .toolbar {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 20px;
      flex-wrap: wrap;
    }
    .search {
      flex: 1;
      min-width: 240px;
      max-width: 520px;
      height: 48px;
      border-radius: 14px;
      background: #fff;
      border: 1.5px solid var(--cm-line);
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 0 14px;
    }
    .search i {
      color: var(--cm-muted);
    }
    .search input {
      flex: 1;
      border: 0;
      outline: none;
      font: inherit;
      font-size: 14px;
      font-weight: 650;
      background: transparent;
      min-width: 0;
    }
    .count {
      font-size: 12.5px;
      font-weight: 700;
      color: var(--cm-muted);
    }
    .layout {
      display: grid;
      grid-template-columns: 240px 1fr;
      gap: 18px;
      align-items: start;
    }
    .rail {
      position: sticky;
      top: 88px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      background: #fff;
      border: 1px solid var(--cm-line);
      border-radius: 16px;
      padding: 10px;
    }
    .rail-item {
      display: flex;
      align-items: center;
      gap: 11px;
      border: 0;
      background: transparent;
      text-align: left;
      padding: 10px 11px;
      border-radius: 12px;
      cursor: pointer;
      font: inherit;
      color: inherit;
      min-height: 52px;
    }
    .rail-item:hover {
      background: var(--cm-canvas);
    }
    .rail-item.on {
      background: #e8f6fc;
    }
    .rail-item strong {
      display: block;
      font-size: 13px;
      font-weight: 800;
    }
    .rail-item small {
      display: block;
      font-size: 11px;
      font-weight: 500;
      color: var(--cm-muted);
      margin-top: 2px;
    }
    .rail-ico,
    .group-ico,
    .ico,
    .feat-ico {
      width: 36px;
      height: 36px;
      border-radius: 11px;
      display: grid;
      place-items: center;
      flex: none;
      background: var(--cm-canvas);
      color: var(--cm-cyan-dark);
    }
    .rail-ico[data-tone='cyan'],
    .group-ico[data-tone='cyan'],
    .ico[data-tone='cyan'],
    .tone-cyan {
      background: #e5f6fd;
      color: var(--cm-cyan-dark);
    }
    .rail-ico[data-tone='blue'],
    .group-ico[data-tone='blue'],
    .ico[data-tone='blue'] {
      background: #e8f0f8;
      color: var(--cm-blue);
    }
    .rail-ico[data-tone='ok'],
    .group-ico[data-tone='ok'],
    .ico[data-tone='ok'] {
      background: #e8f7f0;
      color: var(--cm-ok);
    }
    .rail-ico[data-tone='warn'],
    .group-ico[data-tone='warn'],
    .ico[data-tone='warn'] {
      background: #fff6d6;
      color: var(--cm-warn);
    }
    .rail-ico[data-tone='ink'],
    .group-ico[data-tone='ink'],
    .ico[data-tone='ink'] {
      background: #eef2f5;
      color: var(--cm-ink);
    }
    .main {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 18px;
    }
    .featured,
    .group {
      background: #fff;
      border: 1px solid var(--cm-line);
      border-radius: 16px;
      padding: 18px;
    }
    .sec-head h2,
    .group-head h2 {
      margin: 0;
      font-size: 15px;
      font-weight: 800;
      letter-spacing: -0.01em;
    }
    .sec-head p,
    .group-head p {
      margin: 3px 0 0;
      font-size: 12.5px;
      font-weight: 500;
      color: var(--cm-muted);
    }
    .featured-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 10px;
      margin-top: 14px;
    }
    .feat {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 14px;
      border-radius: 14px;
      background: var(--cm-canvas);
      text-decoration: none;
      color: inherit;
      border: 1px solid transparent;
      min-height: 88px;
    }
    .feat:hover {
      background: #e7f1f9;
      border-color: #c5dceb;
    }
    .feat.accent {
      background: linear-gradient(135deg, #e5f6fd 0%, #f2f8fc 100%);
      border-color: #b7e4f7;
    }
    .feat.accent .feat-ico {
      background: var(--cm-cyan);
      color: var(--cm-ink);
    }
    .feat-body {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .feat-body strong {
      font-size: 14px;
      font-weight: 800;
    }
    .feat-body small {
      font-size: 11.5px;
      font-weight: 500;
      color: var(--cm-muted);
    }
    .tag {
      align-self: flex-start;
      margin-top: 6px;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--cm-cyan-dark);
      background: #fff;
      border-radius: 99px;
      padding: 3px 8px;
    }
    .group-head {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 14px;
    }
    .group-head .badge {
      margin-left: auto;
      font-size: 11px;
      font-weight: 800;
      color: var(--cm-body);
      background: var(--cm-canvas);
      border-radius: 99px;
      padding: 4px 10px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
      gap: 10px;
    }
    .card {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 14px 16px;
      border-radius: 14px;
      background: var(--cm-canvas);
      border: 1px solid transparent;
      text-decoration: none;
      color: inherit;
      min-height: 68px;
    }
    .card:hover {
      background: #e7f1f9;
      border-color: #c5dceb;
    }
    .txt {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .txt strong {
      font-size: 13.5px;
      font-weight: 800;
    }
    .txt small {
      font-size: 11.5px;
      font-weight: 500;
      color: var(--cm-muted);
      margin-top: 2px;
    }
    .chev {
      color: #bccbd6;
      font-size: 0.85rem;
      flex: none;
    }
    .empty {
      background: #fff;
      border: 1px solid var(--cm-line);
      border-radius: 16px;
      padding: 48px 24px;
      text-align: center;
      color: var(--cm-muted);
    }
    .empty i {
      font-size: 1.6rem;
      margin-bottom: 10px;
    }
    .empty strong {
      display: block;
      color: var(--cm-ink);
      font-size: 15px;
      font-weight: 800;
    }
    .empty p {
      margin: 6px 0 16px;
      font-size: 13px;
      font-weight: 500;
    }
    .reset {
      border: 0;
      border-radius: 12px;
      background: var(--cm-cyan);
      color: var(--cm-ink);
      font: inherit;
      font-size: 13px;
      font-weight: 800;
      padding: 10px 16px;
      cursor: pointer;
    }
    @media (max-width: 960px) {
      .layout {
        grid-template-columns: 1fr;
      }
      .rail {
        position: static;
        flex-direction: row;
        overflow-x: auto;
        gap: 4px;
      }
      .rail-item {
        flex: none;
        min-width: 140px;
      }
      .rail-item small {
        display: none;
      }
    }
  `
})
export class ServicesPage {
  private readonly offer = inject(OfferContextService);

  readonly q = signal('');
  readonly activeGroup = signal<'ALL' | CorpFeatureGroup>('ALL');
  readonly groups = computed(() => {
    this.offer.offer();
    this.offer.loaded();
    return servicesByGroup()
      .map((g) => ({ ...g, items: this.offer.filterFeatures(g.items) }))
      .filter((g) => g.items.length > 0);
  });
  private readonly featuredAll = computed(() =>
    this.offer.filterFeatures(featuredServices())
  );

  readonly filteredGroups = computed(() => {
    const needle = this.q().trim().toLowerCase();
    const group = this.activeGroup();
    return this.groups()
      .filter((g) => group === 'ALL' || g.meta.title === group)
      .map((g) => ({
        ...g,
        items: needle
          ? g.items.filter(
              (i: CorpFeature) =>
                i.label.toLowerCase().includes(needle) ||
                i.sub.toLowerCase().includes(needle) ||
                i.group.toLowerCase().includes(needle)
            )
          : g.items
      }))
      .filter((g) => g.items.length > 0);
  });

  readonly visibleGroups = this.filteredGroups;

  readonly featured = computed(() => {
    const needle = this.q().trim().toLowerCase();
    const group = this.activeGroup();
    return this.featuredAll().filter((i) => {
      if (group !== 'ALL' && i.group !== group) return false;
      if (!needle) return true;
      return (
        i.label.toLowerCase().includes(needle) ||
        i.sub.toLowerCase().includes(needle)
      );
    });
  });

  readonly showFeatured = computed(
    () => this.activeGroup() === 'ALL' && !this.q().trim() && this.featured().length > 0
  );

  readonly resultCount = computed(() =>
    this.filteredGroups().reduce((n, g) => n + g.items.length, 0)
  );

  resetFilters(): void {
    this.q.set('');
    this.activeGroup.set('ALL');
  }

  /** Exposé pour typage template / futurs ancres */
  readonly groupOrder = CORP_GROUP_ORDER;
}
