import { Component, input, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';

/**
 * Coquille tableau — look Tableau.dc.html (toolbar, recherche, onglets, footer).
 * Le corps (grille / p-table / rows) est projeté via ng-content.
 */
@Component({
  selector: 'corp-data-table',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="corp-dt">
      <div class="corp-dt-toolbar">
        <div class="corp-dt-heading">
          <div class="corp-dt-title">{{ title() }}</div>
          @if (subtitle()) {
            <div class="corp-dt-sub">{{ subtitle() }}</div>
          }
        </div>
        <div class="corp-dt-tools">
          @if (searchable()) {
            <label class="corp-dt-search">
              <i class="pi pi-search"></i>
              <input
                type="search"
                [ngModel]="query()"
                (ngModelChange)="query.set($event); queryChange.emit($event)"
                [placeholder]="searchPlaceholder()"
              />
            </label>
          }
          <ng-content select="[dtTools]" />
        </div>
      </div>

      @if (tabs().length) {
        <div class="corp-dt-tabs">
          @for (t of tabs(); track t.id) {
            <button
              type="button"
              class="corp-dt-tab"
              [class.on]="activeTab() === t.id"
              (click)="activeTab.set(t.id); tabChange.emit(t.id)"
            >
              {{ t.label }}
              @if (t.count != null) {
                <span>{{ t.count }}</span>
              }
            </button>
          }
        </div>
      }

      <div class="corp-dt-body">
        <ng-content />
      </div>

      @if (footer()) {
        <div class="corp-dt-footer">
          <div class="corp-dt-page-label">{{ footer() }}</div>
          <ng-content select="[dtPager]" />
        </div>
      }
    </div>
  `
})
export class CorpDataTableComponent {
  readonly title = input.required<string>();
  readonly subtitle = input('');
  readonly searchable = input(true);
  readonly searchPlaceholder = input('Rechercher…');
  readonly query = model('');
  readonly tabs = input<{ id: string; label: string; count?: number | string }[]>([]);
  readonly activeTab = model('ALL');
  readonly footer = input('');

  readonly queryChange = output<string>();
  readonly tabChange = output<string>();
}
