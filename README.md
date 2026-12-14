# Coris Corporate — portail web entreprise

Portail B2B **desktop** (Angular 20 + PrimeNG). Même *logique* que le mobile (catalogue de features, shell = chrome), mais UI adaptée au web : login split, sidebar, KPIs, tables.

## Principe

| Mobile | Web (ce portail) |
|--------|------------------|
| Tabs + FAB Services | Sidebar + page Services |
| Banner solde immersif | KPIs + graphique + tables |
| Tuiles `showOnHome` | Grille « Services fréquents » |
| Plugins register | `corp-features.ts` |

## Démarrer

```bash
cd web-app-corporate
npm start
```

→ http://127.0.0.1:4210/ — `admin` / n’importe quel mot de passe.

## Architecture

- `src/app/core/catalog` — déclaration des features (nav, accueil, actions rapides)
- `src/app/layout` — shell sidebar / topbar
- `src/app/feature/*` — pages métier
- Proxy `/api` → payment-2 `localhost:8080`
