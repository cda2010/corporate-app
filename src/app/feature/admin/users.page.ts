import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ACCESS_MODES,
  CORP_DIR_ROLES,
  type CorpDirRole,
  type CorpDirectoryUser,
  type OrgAccessMode,
  type OrgScopeGrant
} from '../../core/org/org-tree.model';
import { OrgTreeService } from '../../core/org/org-tree.service';
import { CorpDataTableComponent } from '../../shared/corp-data-table.component';

/**
 * Admin utilisateurs — rôles GROUP_ADMIN / TREASURER / ACCOUNTANT
 * + scopes DIRECT | DESCENDANTS | SUBTREE.
 */
@Component({
  selector: 'corp-users-admin',
  standalone: true,
  imports: [FormsModule, CorpDataTableComponent],
  template: `
    <div class="page">
      <div class="session">
        <span>Périmètre UI (impersonation locale) :</span>
        <div class="corp-control sm">
          <select
            [ngModel]="org.activeUserId()"
            (ngModelChange)="org.setActiveUser($event)"
          >
            @for (u of org.users(); track u.id) {
              <option [value]="u.id">{{ u.name }} · {{ u.role }}</option>
            }
          </select>
        </div>
        <span class="src" [class.api]="org.source() === 'api'">
          Source : {{ org.source() === 'api' ? 'Identity API' : 'Identity indisponible' }}
        </span>
        <button
          type="button"
          class="corp-btn ghost xs"
          [disabled]="busy()"
          (click)="reload()"
        >
          <i class="pi pi-refresh"></i> Actualiser
        </button>
      </div>

      <corp-data-table
        title="Utilisateurs"
        [subtitle]="countLabel()"
        [(query)]="query"
        [tabs]="tabs()"
        [(activeTab)]="entityFilter"
        [footer]="footerLabel()"
        searchPlaceholder="Rechercher un nom, un e-mail…"
      >
        <button
          type="button"
          class="corp-dt-btn primary"
          [disabled]="busy()"
          (click)="openAdd()"
          dtTools
        >
          <i class="pi pi-user-plus"></i> Ajouter
        </button>

        <div
          class="corp-dt-table"
          style="--cols: minmax(200px,1.6fr) minmax(110px,0.9fr) minmax(160px,1.3fr) minmax(150px,1.2fr) minmax(80px,0.6fr) minmax(120px,0.9fr)"
        >
          <div class="corp-dt-thead" style="grid-template-columns: var(--cols)">
            <span>Utilisateur</span>
            <span>Rôle</span>
            <span>Scope</span>
            <span>Voit</span>
            <span>Actif</span>
            <span></span>
          </div>
          @for (u of filtered(); track u.id) {
            <div
              class="corp-dt-row"
              [class.on]="org.activeUserId() === u.id"
              style="grid-template-columns: var(--cols)"
            >
              <div class="corp-dt-id">
                <span class="corp-dt-av">{{ initials(u.name) }}</span>
                <div>
                  <strong>{{ u.name }}</strong>
                  <small>{{ u.email }}{{ u.username ? ' · @' + u.username : '' }}</small>
                </div>
              </div>
              <div><span class="corp-pill info">{{ u.role }}</span></div>
              <div class="chips">
                @for (s of u.scopes; track s.entityId + s.access) {
                  <span class="corp-chip">
                    {{ entityName(s.entityId) }}
                    <em>{{ s.access }}</em>
                  </span>
                } @empty {
                  <span class="muted">Aucun</span>
                }
              </div>
              <div class="chips">
                @for (id of visibleList(u); track id) {
                  <span class="corp-chip soft">{{ entityName(id) }}</span>
                }
              </div>
              <div>
                <label class="switch">
                  <input
                    type="checkbox"
                    [checked]="u.active"
                    [disabled]="busy()"
                    (change)="toggleActive(u)"
                  />
                  <span>{{ u.active ? 'Oui' : 'Non' }}</span>
                </label>
              </div>
              <div class="corp-dt-acts">
                <button type="button" (click)="org.setActiveUser(u.id)" title="Session">
                  <i class="pi pi-eye"></i>
                </button>
                <button type="button" (click)="openEdit(u)" title="Modifier">
                  <i class="pi pi-pencil"></i>
                </button>
                <button
                  type="button"
                  class="danger"
                  [disabled]="busy()"
                  (click)="remove(u.id)"
                  [title]="org.source() === 'api' ? 'Désactiver' : 'Supprimer'"
                >
                  <i class="pi pi-trash"></i>
                </button>
              </div>
            </div>
          } @empty {
            <div class="corp-dt-empty">
              <i class="pi pi-users"></i>
              <strong>Aucun utilisateur</strong>
              <p>Ajoutez un profil ou changez de filtre.</p>
            </div>
          }
        </div>
      </corp-data-table>

      @if (formOpen()) {
        <div class="corp-modal-backdrop" (click)="closeForm()">
          <div class="corp-modal" (click)="$event.stopPropagation()">
            <div class="corp-modal-head">
              <strong>{{ editingId() ? 'Modifier' : 'Nouvel utilisateur' }}</strong>
              <button type="button" class="icon-btn" (click)="closeForm()">
                <i class="pi pi-times"></i>
              </button>
            </div>
            @if (formError()) {
              <div class="corp-alert err">{{ formError() }}</div>
            }
            <div class="corp-fields cols-2">
              <label class="corp-field">
                <span>Nom</span>
                <div class="corp-control">
                  <input [(ngModel)]="formName" placeholder="Jean" />
                </div>
              </label>
              <label class="corp-field">
                <span>E-mail</span>
                <div class="corp-control">
                  <input [(ngModel)]="formEmail" type="email" placeholder="jean@abc-holding.bf" />
                </div>
              </label>
              <label class="corp-field full">
                <span>Rôle</span>
                <div class="corp-control">
                  <select [(ngModel)]="formRole">
                    @for (r of roles; track r.code) {
                      <option [value]="r.code">{{ r.label }} — {{ r.blurb }}</option>
                    }
                  </select>
                </div>
              </label>
              <label class="corp-check">
                <input type="checkbox" [(ngModel)]="formActive" />
                Compte actif
              </label>
            </div>

            <div class="scopes-block">
              <div class="scopes-head">
                <div>
                  <div class="pick-label">Scopes</div>
                  <div class="pick-sub">Nœud + mode d’accès (héritage)</div>
                </div>
                <button type="button" class="corp-btn ghost xs" (click)="addScope()">+ Scope</button>
              </div>
              @for (s of formScopes; track $index) {
                <div class="scope-row">
                  <div class="corp-control">
                    <select [(ngModel)]="s.entityId">
                      @for (n of org.allNodes(); track n.id) {
                        <option [value]="n.id">
                          {{ n.type === 'GROUP' ? 'GRP' : 'ENT' }} · {{ n.name }}
                        </option>
                      }
                    </select>
                  </div>
                  <div class="corp-control">
                    <select [(ngModel)]="s.access">
                      @for (m of accessModes; track m.code) {
                        <option [value]="m.code">{{ m.label }}</option>
                      }
                    </select>
                  </div>
                  <button type="button" class="corp-btn danger xs" (click)="removeScope($index)">×</button>
                </div>
                <p class="mode-hint">
                  {{ modeBlurb(s.access) }}
                </p>
              } @empty {
                <p class="muted">Ajoutez au moins un scope.</p>
              }
              @if (formScopes.length) {
                <div class="preview">
                  <div class="pick-label">Aperçu — nœuds visibles</div>
                  <div class="chips">
                    @for (id of previewVisible(); track id) {
                      <span class="corp-chip soft">{{ entityName(id) }}</span>
                    } @empty {
                      <span class="muted">Aucun</span>
                    }
                  </div>
                </div>
              }
            </div>

            <div class="corp-modal-actions">
              <button type="button" class="corp-btn ghost" [disabled]="busy()" (click)="closeForm()">
                Annuler
              </button>
              <button
                type="button"
                class="corp-btn primary"
                [disabled]="busy()"
                (click)="saveForm()"
              >
                {{ busy() ? 'Enregistrement…' : 'Enregistrer' }}
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    .page { padding: 24px 28px 40px; }
    .session {
      display: flex; flex-wrap: wrap; align-items: center; gap: 10px;
      margin-bottom: 12px; padding: 10px 14px; border-radius: 12px;
      background: #e8f4fb; font-size: 13px; font-weight: 700;
    }
    .session .corp-control {
      min-width: 220px;
      background: #fff;
    }
    .session .src {
      margin-left: auto;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--cm-label);
      padding: 4px 8px;
      border-radius: 999px;
      background: #fff;
    }
    .session .src.api {
      color: var(--cm-ok, #0a7);
      background: #e8f8ef;
    }
    .chips { display: flex; flex-wrap: wrap; gap: 5px; }
    .muted { color: var(--cm-label); font-size: 12px; }
    .switch {
      display: inline-flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 700;
      cursor: pointer;
    }
    .scopes-block {
      margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--cm-line-soft);
    }
    .scopes-head {
      display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;
    }
    .pick-label {
      font-size: 11px; font-weight: 800; letter-spacing: 0.06em;
      text-transform: uppercase; color: var(--cm-label);
    }
    .pick-sub { font-size: 12px; font-weight: 600; color: var(--cm-label); margin-top: 2px; }
    .scope-row { display: grid; grid-template-columns: 1.4fr 1fr auto; gap: 8px; margin-bottom: 4px; }
    .mode-hint { margin: 0 0 10px; font-size: 11.5px; color: var(--cm-label); font-weight: 600; }
    .preview { margin-top: 8px; padding: 10px; border-radius: 12px; background: var(--cm-canvas); }
    .corp-alert { margin-bottom: 10px; }
  `
})
export class UsersAdminPage {
  readonly org = inject(OrgTreeService);
  readonly roles = CORP_DIR_ROLES.filter((r) =>
    ['GROUP_ADMIN', 'TREASURER', 'ACCOUNTANT', 'MAKER', 'CHECKER'].includes(r.code)
  );
  readonly accessModes = ACCESS_MODES;
  readonly entityFilter = signal<string>('ALL');
  readonly query = signal('');
  readonly busy = signal(false);

  readonly formOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly formError = signal<string | null>(null);

  formName = '';
  formEmail = '';
  formRole: CorpDirRole = 'ACCOUNTANT';
  formActive = true;
  formScopes: OrgScopeGrant[] = [];

  readonly tabs = computed(() => [
    { id: 'ALL', label: 'Tous', count: this.org.users().length },
    ...this.org.allNodes().map((n) => ({
      id: n.id,
      label: n.name,
      count: this.org.users().filter((u) => this.org.accessibleIdsFor(u).has(n.id)).length
    }))
  ]);

  readonly filtered = computed(() => {
    const f = this.entityFilter();
    const q = this.query().trim().toLowerCase();
    let users = this.org.users();
    if (f !== 'ALL') users = users.filter((u) => this.org.accessibleIdsFor(u).has(f));
    if (q) {
      users = users.filter((u) => `${u.name} ${u.email} ${u.role}`.toLowerCase().includes(q));
    }
    return users;
  });

  readonly countLabel = computed(() => {
    const n = this.filtered().length;
    const active = this.org.users().filter((u) => u.active).length;
    return `${n} utilisateur${n > 1 ? 's' : ''} · ${active} actif(s) · ${this.org.source()}`;
  });

  async reload(): Promise<void> {
    this.busy.set(true);
    try {
      await this.org.hydrateFromApi();
    } finally {
      this.busy.set(false);
    }
  }

  readonly footerLabel = computed(
    () => `${this.filtered().length} ligne${this.filtered().length > 1 ? 's' : ''} affichées`
  );

  entityName(id: string): string {
    return this.org.allNodes().find((e) => e.id === id)?.name ?? id;
  }

  visibleList(u: CorpDirectoryUser): string[] {
    return [...this.org.accessibleIdsFor(u)];
  }

  previewVisible(): string[] {
    return [
      ...this.org.accessibleIdsFor({
        id: 'preview',
        name: '',
        email: '',
        role: this.formRole,
        active: true,
        scopes: this.formScopes
      })
    ];
  }

  modeBlurb(access: OrgAccessMode): string {
    return ACCESS_MODES.find((m) => m.code === access)?.blurb ?? '';
  }

  initials(name: string): string {
    return name
      .split(/\s+/)
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }

  openAdd(): void {
    this.editingId.set(null);
    this.formName = '';
    this.formEmail = '';
    this.formRole = 'ACCOUNTANT';
    this.formActive = true;
    this.formScopes = [
      { entityId: this.org.legalEntities()[0]?.id || this.org.tree().id, access: 'DIRECT' }
    ];
    this.formError.set(null);
    this.formOpen.set(true);
  }

  openEdit(u: CorpDirectoryUser): void {
    this.editingId.set(u.id);
    this.formName = u.name;
    this.formEmail = u.email;
    this.formRole = u.role;
    this.formActive = u.active;
    this.formScopes = u.scopes.map((s) => ({ ...s }));
    this.formError.set(null);
    this.formOpen.set(true);
  }

  closeForm(): void {
    this.formOpen.set(false);
    this.formError.set(null);
  }

  addScope(): void {
    this.formScopes = [
      ...this.formScopes,
      { entityId: this.org.tree().id, access: 'DIRECT' }
    ];
  }

  removeScope(i: number): void {
    this.formScopes = this.formScopes.filter((_, idx) => idx !== i);
  }

  async saveForm(): Promise<void> {
    this.formError.set(null);
    this.busy.set(true);
    try {
      if (!this.formName.trim() || !this.formEmail.trim()) {
        throw new Error('Nom et e-mail requis');
      }
      if (!this.formScopes.length) throw new Error('Au moins un scope requis');
      const id = this.editingId();
      if (id) {
        await this.org.updateUser(id, {
          name: this.formName,
          email: this.formEmail,
          role: this.formRole,
          active: this.formActive,
          scopes: this.formScopes
        });
      } else {
        await this.org.addUser({
          name: this.formName,
          email: this.formEmail,
          role: this.formRole,
          active: this.formActive,
          scopes: this.formScopes
        });
      }
      this.closeForm();
    } catch (e) {
      this.formError.set(this.org.httpErrorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  async toggleActive(u: CorpDirectoryUser): Promise<void> {
    this.busy.set(true);
    try {
      await this.org.updateUser(u.id, { active: !u.active });
    } catch (e) {
      alert(this.org.httpErrorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  async remove(id: string): Promise<void> {
    const msg =
      this.org.source() === 'api'
        ? 'Désactiver cet utilisateur Identity ?'
        : 'Supprimer cet utilisateur ?';
    if (!confirm(msg)) return;
    this.busy.set(true);
    try {
      await this.org.removeUser(id);
    } catch (e) {
      alert(this.org.httpErrorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
