import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  formatAmount,
  type OrgAccount,
  type OrgNode,
  type OrgNodeType
} from '../../core/org/org-tree.model';
import { OrgTreeService } from '../../core/org/org-tree.service';

type TreeRow =
  | {
      kind: 'node';
      node: OrgNode;
      depth: number;
      hasKids: boolean;
      open: boolean;
      childEntities: number;
      accountCount: number;
    }
  | {
      kind: 'account';
      account: OrgAccount;
      parent: OrgNode;
      depth: number;
    };

function countChildEntities(node: OrgNode): number {
  let n = 0;
  for (const c of node.children ?? []) {
    n += 1 + countChildEntities(c);
  }
  return n;
}

function countAccountsDeep(node: OrgNode): number {
  let n = node.accountList?.length ?? 0;
  for (const c of node.children ?? []) n += countAccountsDeep(c);
  return n;
}

function sumBalance(node: OrgNode): number {
  let t = 0;
  for (const a of node.accountList ?? []) t += a.balance ?? 0;
  for (const c of node.children ?? []) t += sumBalance(c);
  return t;
}

function pathTo(root: OrgNode, id: string): OrgNode[] {
  const walk = (node: OrgNode, trail: OrgNode[]): OrgNode[] | null => {
    const next = [...trail, node];
    if (node.id === id) return next;
    for (const c of node.children ?? []) {
      const f = walk(c, next);
      if (f) return f;
    }
    return null;
  };
  return walk(root, []) ?? [root];
}

function accIcon(label: string): string {
  const l = label.toLowerCase();
  if (l.includes('salaire') || l.includes('paie')) return 'pi-wallet';
  if (l.includes('fiscal') || l.includes('taxe')) return 'pi-file';
  if (l.includes('fournisseur') || l.includes('dépense')) return 'pi-shopping-cart';
  if (l.includes('consolid') || l.includes('trésor')) return 'pi-sitemap';
  if (l.includes('devise') || l.includes('eur')) return 'pi-globe';
  return 'pi-credit-card';
}

/**
 * Admin arborescence — UI inspirée du mockup « Arborescence Corporate.dc.html »
 * (expand/collapse, détail + stats, comptes dans l’arbre). Concept inchangé : GROUP / LEGAL_ENTITY.
 */
@Component({
  selector: 'corp-org-tree',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="page">
      <header class="hero">
        <div class="hero-txt">
          <div class="eyebrow">Corporate · Admin</div>
          <h1>Structure du client</h1>
          <p>Groupe, filiales et comptes rattachés</p>
        </div>
        <div class="hero-acts">
          <button type="button" class="corp-btn ghost" (click)="collapseAll()">
            <i class="pi pi-minus"></i> Replier
          </button>
          <button type="button" class="corp-btn ghost" (click)="expandAll()">
            <i class="pi pi-plus"></i> Tout déplier
          </button>
          <button type="button" class="corp-btn ghost" (click)="org.resetDemo()">Actualiser</button>
          <span class="source-pill" [class.api]="org.source() === 'api'">
            {{ org.source() === 'api' ? 'Identity API' : 'Identity indisponible' }}
          </span>
          <button type="button" class="corp-btn primary" (click)="openAccAdd()">
            <i class="pi pi-plus"></i> Ajouter un compte
          </button>
        </div>
      </header>

      <div class="grid">
        <section class="panel tree-panel">
          <div class="panel-head">
            <i class="pi pi-sitemap accent"></i>
            <strong>Arborescence</strong>
            <span class="counter">{{ nodeCount() }} nœuds · {{ org.accountCount() }} comptes</span>
          </div>

          <div class="tree">
            @for (row of treeRows(); track trackRow($index, row)) {
              @if (row.kind === 'node') {
                <div
                  class="row node-row"
                  [class.on]="org.selectedId() === row.node.id"
                  [style.padding-left.px]="10 + row.depth * 26"
                  (click)="org.select(row.node.id)"
                >
                  <button
                    type="button"
                    class="chev"
                    [class.invisible]="!row.hasKids"
                    (click)="toggle($event, row.node.id)"
                    [attr.aria-expanded]="row.open"
                  >
                    <i class="pi" [class.pi-chevron-down]="row.open" [class.pi-chevron-right]="!row.open"></i>
                  </button>
                  <span class="ico" [attr.data-type]="row.node.type">
                    <i
                      class="pi"
                      [class.pi-share-alt]="row.node.type === 'GROUP'"
                      [class.pi-building]="row.node.type === 'LEGAL_ENTITY'"
                    ></i>
                  </span>
                  <span class="txt">
                    <strong>{{ row.node.name }}</strong>
                    <small>
                      {{ typeLabel(row.node.type) }} · {{ row.node.id }} ·
                      {{ row.accountCount }} compte{{ row.accountCount > 1 ? 's' : '' }}
                      @if (row.childEntities) {
                        · {{ row.childEntities }} filiale{{ row.childEntities > 1 ? 's' : '' }}
                      }
                    </small>
                  </span>
                  <button
                    type="button"
                    class="add-btn"
                    title="Ajouter un compte"
                    (click)="quickAddAcc($event, row.node.id)"
                  >
                    <i class="pi pi-plus"></i>
                  </button>
                </div>
              } @else {
                <div
                  class="row acc-row"
                  [style.padding-left.px]="10 + row.depth * 26"
                  (click)="org.select(row.parent.id)"
                >
                  <span class="chev invisible"></span>
                  <span class="ico soft"><i class="pi" [class]="accIcon(row.account.label)"></i></span>
                  <span class="txt">
                    <strong class="lite">{{ row.account.label }}</strong>
                    <small>{{ row.account.id }} · {{ row.account.iban || 'IBAN —' }}</small>
                  </span>
                  <span class="amt">{{ fmt(row.account.balance, row.account.currency) }}</span>
                </div>
              }
            }
          </div>

          <div class="tree-foot">
            <button type="button" class="corp-btn ghost xs" (click)="openAdd(org.tree().id)">
              <i class="pi pi-plus"></i> Ajouter une entité
            </button>
            <button type="button" class="corp-btn ghost xs" (click)="openAdd(org.selectedId())">
              <i class="pi pi-sitemap"></i> Enfant sous sélection
            </button>
            <button type="button" class="corp-btn ghost xs" (click)="openEdit(org.selected())">
              <i class="pi pi-pencil"></i> Modifier
            </button>
            <button
              type="button"
              class="corp-btn ghost xs danger-txt"
              [disabled]="org.selectedId() === org.tree().id"
              (click)="remove(org.selectedId())"
            >
              <i class="pi pi-trash"></i> Supprimer
            </button>
          </div>
        </section>

        <div class="side">
          <section class="panel detail">
            <div class="crumb">{{ breadcrumb() }}</div>
            <div class="sel-head">
              <span class="sel-ico" [attr.data-type]="org.selected().type">
                <i
                  class="pi"
                  [class.pi-share-alt]="org.selected().type === 'GROUP'"
                  [class.pi-building]="org.selected().type === 'LEGAL_ENTITY'"
                ></i>
              </span>
              <div class="sel-txt">
                <h2>{{ org.selected().name }}</h2>
                <p>{{ org.selected().id }} · {{ typeLabel(org.selected().type) }}</p>
              </div>
              <span class="type-pill">{{ typeLabel(org.selected().type) }}</span>
            </div>

            <div class="stats">
              <div class="stat">
                <span>Entités rattachées</span>
                <strong>{{ selChildEntities() }}</strong>
              </div>
              <div class="stat">
                <span>Comptes</span>
                <strong>{{ selAccountCount() }}</strong>
              </div>
              <div class="stat">
                <span>Solde consolidé</span>
                <strong>{{ fmt(selBalance(), 'XOF') }}</strong>
              </div>
            </div>

            <div class="hint-bar">
              <i class="pi pi-shield"></i>
              <span>
                Les règles d’approbation et les scopes utilisateurs s’appliquent à cette entité et
                à son sous-arbre.
              </span>
            </div>
          </section>

          <section class="panel accounts">
            <div class="panel-head">
              <i class="pi pi-wallet accent"></i>
              <strong>Comptes de l’entité</strong>
              <button type="button" class="link-add" (click)="openAccAdd()">
                <i class="pi pi-plus"></i> Ajouter
              </button>
            </div>

            @if (!(org.selectedAccounts().length)) {
              <div class="empty">Aucun compte — ajoutez le premier.</div>
            } @else {
              @for (a of org.selectedAccounts(); track a.id) {
                <div class="acc-item">
                  <span class="ico soft"><i class="pi" [class]="accIcon(a.label)"></i></span>
                  <div class="acc-txt">
                    <strong>{{ a.label }}</strong>
                    <small>{{ a.id }} · {{ a.iban || 'IBAN non renseigné' }}</small>
                  </div>
                  <div class="acc-right">
                    <strong>{{ fmt(a.balance, a.currency) }}</strong>
                    <small>Actif</small>
                  </div>
                  <div class="acc-acts">
                    <button type="button" (click)="openAccEdit(a)" title="Modifier">
                      <i class="pi pi-pencil"></i>
                    </button>
                    <button type="button" class="danger" (click)="removeAcc(a.id)" title="Supprimer">
                      <i class="pi pi-trash"></i>
                    </button>
                  </div>
                </div>
              }
            }
            <div class="foot-note">
              Un compte créé ici hérite des plafonds et des validateurs de l’entité parente.
            </div>
          </section>
        </div>
      </div>

      @if (formOpen()) {
        <div class="corp-modal-backdrop" (click)="closeForm()">
          <div class="corp-modal sm" (click)="$event.stopPropagation()">
            <div class="corp-modal-head">
              <div>
                <strong>{{ editingId() ? 'Modifier le nœud' : 'Nouvelle entité' }}</strong>
                <p>GROUP (holding) ou LEGAL_ENTITY (filiale)</p>
              </div>
              <button type="button" class="icon-btn" (click)="closeForm()">
                <i class="pi pi-times"></i>
              </button>
            </div>
            @if (formError()) {
              <div class="corp-alert err">{{ formError() }}</div>
            }
            <div class="corp-fields cols-2">
              <label class="corp-field">
                <span>Identifiant</span>
                <div class="corp-control">
                  <input [(ngModel)]="formId" [disabled]="!!editingId()" placeholder="BF002" />
                </div>
              </label>
              <label class="corp-field">
                <span>Nom</span>
                <div class="corp-control">
                  <input [(ngModel)]="formName" placeholder="ABC Côte d’Ivoire" />
                </div>
              </label>
              <label class="corp-field full">
                <span>Type</span>
                <div class="corp-control">
                  <select [(ngModel)]="formType" [disabled]="!!editingId()">
                    <option value="GROUP">GROUP — Holding / sous-groupe</option>
                    <option value="LEGAL_ENTITY">LEGAL_ENTITY — Filiale</option>
                  </select>
                </div>
              </label>
            </div>
            <div class="corp-modal-actions">
              <button type="button" class="corp-btn ghost" (click)="closeForm()">Annuler</button>
              <button type="button" class="corp-btn primary" (click)="saveForm()">Enregistrer</button>
            </div>
          </div>
        </div>
      }

      @if (accOpen()) {
        <div class="corp-modal-backdrop" (click)="closeAcc()">
          <div class="corp-modal sm" (click)="$event.stopPropagation()">
            <div class="corp-modal-head">
              <div>
                <strong>{{ accEditingId() ? 'Modifier le compte' : 'Nouveau compte' }}</strong>
                <p>Rattaché à {{ org.selected().name }}</p>
              </div>
              <button type="button" class="icon-btn" (click)="closeAcc()">
                <i class="pi pi-times"></i>
              </button>
            </div>
            @if (accError()) {
              <div class="corp-alert err">{{ accError() }}</div>
            }
            <div class="corp-fields cols-2">
              <label class="corp-field">
                <span>Identifiant</span>
                <div class="corp-control">
                  <input [(ngModel)]="accId" [disabled]="!!accEditingId()" placeholder="BF001-C05" />
                </div>
              </label>
              <label class="corp-field">
                <span>Devise</span>
                <div class="corp-control">
                  <input [(ngModel)]="accCurrency" placeholder="XOF" />
                </div>
              </label>
              <label class="corp-field full">
                <span>Libellé</span>
                <div class="corp-control">
                  <input [(ngModel)]="accLabel" placeholder="Compte courant" />
                </div>
              </label>
              <label class="corp-field">
                <span>Solde</span>
                <div class="corp-control">
                  <input type="number" [(ngModel)]="accBalance" />
                </div>
              </label>
              <label class="corp-field">
                <span>IBAN / RIB</span>
                <div class="corp-control">
                  <input [(ngModel)]="accIban" placeholder="BF12 CORI …" />
                </div>
              </label>
            </div>
            <button type="button" class="corp-btn primary wide" (click)="saveAcc()">
              <i class="pi pi-check"></i>
              {{ accEditingId() ? 'Enregistrer' : 'Créer le compte' }}
            </button>
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    .page { padding: 0 0 40px; }
    .hero {
      display: flex; align-items: center; gap: 18px; flex-wrap: wrap;
      padding: 18px 28px; background: #fff; border-bottom: 1px solid #e3edf4;
    }
    .eyebrow {
      font-size: 11.5px; font-weight: 800; letter-spacing: 0.08em;
      text-transform: uppercase; color: #0079ad;
    }
    .hero h1 {
      margin: 3px 0 0; font-size: 19px; font-weight: 800; letter-spacing: -0.02em;
    }
    .hero p { margin: 2px 0 0; font-size: 12.5px; font-weight: 500; color: #7c8b96; }
    .hero-acts { display: flex; gap: 10px; flex-wrap: wrap; margin-left: auto; align-items: center; }
    .source-pill {
      height: 34px;
      padding: 0 12px;
      border-radius: 99px;
      border: 1.5px solid var(--cm-line);
      background: #f2f8fc;
      font-size: 11.5px;
      font-weight: 800;
      color: var(--cm-muted);
      display: inline-flex;
      align-items: center;
    }
    .source-pill.api {
      background: var(--cm-ok-soft, #e4f6ee);
      border-color: #0e8f63;
      color: #0a5b40;
    }
    .grid {
      display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
      gap: 20px; align-items: start; padding: 20px 28px 0;
    }
    @media (max-width: 1100px) { .grid { grid-template-columns: 1fr; } }
    .side { display: flex; flex-direction: column; gap: 16px; }
    .panel {
      background: #fff; border: 1px solid #e3edf4; border-radius: 18px; overflow: hidden;
    }
    .panel-head {
      display: flex; align-items: center; gap: 10px;
      padding: 14px 16px; border-bottom: 1px solid #eef4f8;
    }
    .panel-head strong { font-size: 14px; font-weight: 800; }
    .panel-head .accent { color: #0079ad; font-size: 1.05rem; }
    .counter { margin-left: auto; font-size: 11.5px; font-weight: 700; color: #7c8b96; }
    .link-add {
      margin-left: auto; height: 34px; padding: 0 12px; border-radius: 10px;
      background: #f2f8fc; border: 1.5px solid #e3edf4; color: #0079ad;
      font: inherit; font-size: 12.5px; font-weight: 800; cursor: pointer;
      display: inline-flex; align-items: center; gap: 7px;
    }
    .tree { padding: 8px 8px 6px; }
    .row {
      display: flex; align-items: center; gap: 10px; min-height: 52px;
      padding-top: 6px; padding-bottom: 6px; padding-right: 10px;
      border-radius: 12px; cursor: pointer;
    }
    .row:hover { background: #f4f9fc; }
    .node-row.on { background: #f2f6f9; }
    .chev {
      width: 24px; height: 24px; flex: none; border: 0; border-radius: 8px;
      background: transparent; cursor: pointer; color: #7c8b96; display: grid; place-items: center;
    }
    .invisible { visibility: hidden; pointer-events: none; }
    .ico {
      width: 34px; height: 34px; flex: none; border-radius: 11px;
      display: grid; place-items: center;
    }
    .ico[data-type='GROUP'] { background: #0079b8; color: #ffdd00; }
    .ico[data-type='LEGAL_ENTITY'] { background: #eaf5fb; color: #0079ad; }
    .ico.soft { background: #f2f8fc; color: #7c8b96; }
    .txt { min-width: 0; flex: 1; }
    .txt strong {
      display: block; font-size: 13.5px; font-weight: 800; letter-spacing: -0.01em;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .txt strong.lite { font-weight: 700; }
    .txt small {
      display: block; font-size: 11.5px; font-weight: 600; color: #7c8b96; margin-top: 2px;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .amt {
      font-size: 12.5px; font-weight: 800; flex: none; text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .add-btn {
      width: 32px; height: 32px; flex: none; border-radius: 10px;
      background: #f2f8fc; border: 1.5px solid #e3edf4; cursor: pointer; color: #0079ad;
      display: grid; place-items: center;
    }
    .add-btn:hover { background: #009fe3; border-color: #009fe3; color: #06283a; }
    .tree-foot {
      display: flex; flex-wrap: wrap; gap: 8px; padding: 10px 14px 14px;
      border-top: 1px solid #eef4f8;
    }
    .detail { padding: 18px; }
    .crumb { font-size: 11.5px; font-weight: 700; color: #7c8b96; }
    .sel-head { display: flex; align-items: center; gap: 12px; margin-top: 10px; }
    .sel-ico {
      width: 46px; height: 46px; flex: none; border-radius: 14px;
      display: grid; place-items: center; font-size: 1.2rem;
    }
    .sel-ico[data-type='GROUP'] { background: #0079b8; color: #ffdd00; }
    .sel-ico[data-type='LEGAL_ENTITY'] { background: #eaf5fb; color: #0079ad; }
    .sel-txt { min-width: 0; flex: 1; }
    .sel-txt h2 {
      margin: 0; font-size: 19px; font-weight: 800; letter-spacing: -0.02em;
    }
    .sel-txt p { margin: 2px 0 0; font-size: 12.5px; font-weight: 600; color: #7c8b96; }
    .type-pill {
      flex: none; font-size: 11px; font-weight: 800; letter-spacing: 0.06em;
      text-transform: uppercase; color: #06283a; background: #ffdd00;
      border-radius: 99px; padding: 5px 10px;
    }
    .stats {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
      gap: 10px; margin-top: 16px;
    }
    .stat {
      border-radius: 14px; background: #f2f8fc; padding: 12px 13px;
    }
    .stat span {
      display: block; font-size: 10.5px; font-weight: 800; letter-spacing: 0.07em;
      text-transform: uppercase; color: #8b9ba7;
    }
    .stat strong {
      display: block; margin-top: 5px; font-size: 17px; font-weight: 800;
      letter-spacing: -0.02em;
    }
    .hint-bar {
      display: flex; align-items: center; gap: 9px; margin-top: 14px;
      padding: 11px 13px; border-radius: 14px; background: #f2f8fc;
      font-size: 12px; font-weight: 600; color: #4a5a66;
    }
    .hint-bar i { color: #0079ad; }
    .accounts .empty {
      padding: 28px 16px; text-align: center; color: #7c8b96;
      font-size: 13px; font-weight: 600;
    }
    .acc-item {
      display: flex; align-items: center; gap: 12px;
      padding: 13px 16px; border-bottom: 1px solid #f3f7fa;
    }
    .acc-txt { min-width: 0; flex: 1; }
    .acc-txt strong {
      display: block; font-size: 13.5px; font-weight: 800;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .acc-txt small { display: block; font-size: 11.5px; font-weight: 600; color: #7c8b96; margin-top: 2px; }
    .acc-right { text-align: right; flex: none; }
    .acc-right strong { display: block; font-size: 13.5px; font-weight: 800; }
    .acc-right small { display: block; font-size: 11px; font-weight: 700; color: #7c8b96; margin-top: 2px; }
    .acc-acts { display: flex; gap: 4px; }
    .acc-acts button {
      width: 32px; height: 32px; border: 0; border-radius: 9px;
      background: #f2f8fc; cursor: pointer; color: #06283a;
    }
    .acc-acts .danger { color: #9b2c2c; }
    .foot-note {
      padding: 12px 16px; font-size: 11.5px; font-weight: 600; color: #7c8b96;
    }
    .corp-btn.wide {
      width: 100%; height: 52px; border-radius: 14px; justify-content: center;
      font-size: 15.5px; margin-top: 18px;
    }
    .danger-txt { color: #9b2c2c !important; }
    .corp-alert { margin-bottom: 10px; }
  `
})
export class OrgTreePage {
  readonly org = inject(OrgTreeService);
  readonly fmt = formatAmount;
  readonly accIcon = accIcon;

  /** id → expanded */
  readonly expanded = signal<Record<string, boolean>>(this.seedExpanded());

  readonly formOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly parentId = signal<string | null>(null);
  readonly formError = signal<string | null>(null);
  formId = '';
  formName = '';
  formType: OrgNodeType = 'LEGAL_ENTITY';

  readonly accOpen = signal(false);
  readonly accEditingId = signal<string | null>(null);
  readonly accError = signal<string | null>(null);
  accId = '';
  accLabel = '';
  accCurrency = 'XOF';
  accBalance = 0;
  accIban = '';

  readonly treeRows = computed(() => {
    const exp = this.expanded();
    const rows: TreeRow[] = [];
    const push = (node: OrgNode, depth: number) => {
      const open = exp[node.id] !== false;
      const hasKids =
        (node.children?.length ?? 0) > 0 || (node.accountList?.length ?? 0) > 0;
      rows.push({
        kind: 'node',
        node,
        depth,
        hasKids,
        open,
        childEntities: countChildEntities(node),
        accountCount: node.accountList?.length ?? 0
      });
      if (!open) return;
      for (const a of node.accountList ?? []) {
        rows.push({ kind: 'account', account: a, parent: node, depth: depth + 1 });
      }
      for (const c of node.children ?? []) push(c, depth + 1);
    };
    push(this.org.tree(), 0);
    return rows;
  });

  readonly breadcrumb = computed(() =>
    pathTo(this.org.tree(), this.org.selectedId())
      .map((n) => n.name)
      .join('  ›  ')
  );

  readonly nodeCount = computed(() => {
    let n = 0;
    const walk = (node: OrgNode) => {
      n += 1;
      for (const c of node.children ?? []) walk(c);
    };
    walk(this.org.tree());
    return n;
  });

  readonly selChildEntities = computed(() => countChildEntities(this.org.selected()));
  readonly selAccountCount = computed(() => countAccountsDeep(this.org.selected()));
  readonly selBalance = computed(() => sumBalance(this.org.selected()));

  typeLabel(type: OrgNodeType): string {
    return type === 'GROUP' ? 'Holding' : 'Filiale';
  }

  trackRow(_i: number, row: TreeRow): string {
    return row.kind === 'node' ? `n-${row.node.id}` : `a-${row.parent.id}-${row.account.id}`;
  }

  toggle(ev: Event, id: string): void {
    ev.stopPropagation();
    this.expanded.update((m) => ({ ...m, [id]: m[id] === false }));
  }

  expandAll(): void {
    const next: Record<string, boolean> = {};
    const walk = (n: OrgNode) => {
      next[n.id] = true;
      for (const c of n.children ?? []) walk(c);
    };
    walk(this.org.tree());
    this.expanded.set(next);
  }

  collapseAll(): void {
    const next: Record<string, boolean> = {};
    const walk = (n: OrgNode) => {
      next[n.id] = n.id === this.org.tree().id;
      for (const c of n.children ?? []) walk(c);
    };
    walk(this.org.tree());
    this.expanded.set(next);
  }

  quickAddAcc(ev: Event, nodeId: string): void {
    ev.stopPropagation();
    this.org.select(nodeId);
    this.expanded.update((m) => ({ ...m, [nodeId]: true }));
    this.openAccAdd();
  }

  openAdd(parentId: string): void {
    this.editingId.set(null);
    this.parentId.set(parentId);
    this.formId = '';
    this.formName = '';
    this.formType = 'LEGAL_ENTITY';
    this.formError.set(null);
    this.formOpen.set(true);
  }

  openEdit(node: OrgNode): void {
    this.editingId.set(node.id);
    this.parentId.set(null);
    this.formId = node.id;
    this.formName = node.name;
    this.formType = node.type;
    this.formError.set(null);
    this.formOpen.set(true);
  }

  closeForm(): void {
    this.formOpen.set(false);
    this.formError.set(null);
  }

  async saveForm(): Promise<void> {
    this.formError.set(null);
    try {
      const id = this.editingId();
      if (id) {
        this.org.updateNode(id, { name: this.formName, type: this.formType });
      } else {
        const parent = this.parentId();
        if (!parent) throw new Error('Parent manquant');
        if (!this.formId.trim() || !this.formName.trim()) {
          throw new Error('Identifiant et nom requis');
        }
        await this.org.addChild(parent, {
          id: this.formId,
          name: this.formName,
          type: this.formType,
          accountList: []
        });
        this.expanded.update((m) => ({ ...m, [parent]: true, [this.formId.trim()]: true }));
      }
      this.closeForm();
    } catch (e) {
      this.formError.set(e instanceof Error ? e.message : 'Erreur');
    }
  }

  remove(id: string): void {
    if (!confirm(`Supprimer ${id} et ses enfants ?`)) return;
    try {
      this.org.removeNode(id);
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Erreur');
    }
  }

  openAccAdd(): void {
    const ent = this.org.selected();
    this.accEditingId.set(null);
    this.accId = `${ent.id}-C${String((ent.accountList?.length ?? 0) + 1).padStart(2, '0')}`;
    this.accLabel = '';
    this.accCurrency = 'XOF';
    this.accBalance = 0;
    this.accIban = '';
    this.accError.set(null);
    this.accOpen.set(true);
  }

  openAccEdit(a: OrgAccount): void {
    this.accEditingId.set(a.id);
    this.accId = a.id;
    this.accLabel = a.label;
    this.accCurrency = a.currency;
    this.accBalance = a.balance ?? 0;
    this.accIban = a.iban ?? '';
    this.accError.set(null);
    this.accOpen.set(true);
  }

  closeAcc(): void {
    this.accOpen.set(false);
    this.accError.set(null);
  }

  async saveAcc(): Promise<void> {
    this.accError.set(null);
    const entityId = this.org.selectedId();
    try {
      if (!this.accLabel.trim()) throw new Error('Libellé requis');
      const editId = this.accEditingId();
      if (editId) {
        this.org.updateAccount(entityId, editId, {
          label: this.accLabel,
          currency: this.accCurrency,
          balance: this.accBalance,
          iban: this.accIban
        });
      } else {
        if (!this.accId.trim()) throw new Error('Identifiant requis');
        await this.org.addAccount(entityId, {
          id: this.accId,
          label: this.accLabel,
          currency: this.accCurrency,
          balance: this.accBalance,
          iban: this.accIban
        });
        this.expanded.update((m) => ({ ...m, [entityId]: true }));
      }
      this.closeAcc();
    } catch (e) {
      this.accError.set(e instanceof Error ? e.message : 'Erreur');
    }
  }

  removeAcc(accountId: string): void {
    if (!confirm(`Supprimer le compte ${accountId} ?`)) return;
    try {
      this.org.removeAccount(this.org.selectedId(), accountId);
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Erreur');
    }
  }

  private seedExpanded(): Record<string, boolean> {
    const next: Record<string, boolean> = {};
    const walk = (n: OrgNode, depth: number) => {
      next[n.id] = depth < 2;
      for (const c of n.children ?? []) walk(c, depth + 1);
    };
    try {
      walk(this.org.tree(), 0);
    } catch {
      next['H001'] = true;
    }
    return next;
  }
}
