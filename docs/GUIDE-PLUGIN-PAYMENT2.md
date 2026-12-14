# Guide développeur — plugins + payment-2

Comment ajouter le **système de plugins** dans une application Angular et brancher les parcours métier sur **payment-2**.

Références dans le monorepo :

| App | SDK plugins | Intégration payment-2 |
|-----|-------------|------------------------|
| `mobile-app` | `CatalogPlugin` + `docs/GUIDE-NOUVEAU-PLUGIN.md` | Complet (MOBILE / RETAIL) |
| `web-app-corporate` | `src/app/core/plugin/` | Complet (WEB / CORPORATE) |
| `web-app-agent` | `src/app/core/plugin/` | Catalogue dual AGENT / MERCHANT |

---

## 1. Vue d’ensemble

```
Shell (nav / home / services)
        ▲
        │  services() + capabilities()
   PluginManager
   (register → bootstrap → merge routes)
        ▲
   plugins/<id>/          ← une feature = un plugin
        │
   Payment2ApiClient  →  /api/v1/gateway/*
        │
   payment-2 (:8080)
```

**Règles d’or**

1. Le shell ne hardcode **pas** les routes métier.
2. Ajouter / retirer une feature = dossier plugin + `register(...)`.
3. Les écrans FORM / OTP / WAIT / SUCCESS viennent de **payment-2**, pas d’un wizard local figé.
4. Le client orchestre ; le gateway décide du contenu et de la validation.

---

## 2. Intégrer le système de plugins

### 2.1 SDK minimal — `src/app/core/plugin/`

Copier depuis `web-app-corporate/src/app/core/plugin/` (ou agent) :

| Fichier | Rôle |
|---------|------|
| `plugin.types.ts` | `CatalogPlugin`, routes, services, capabilities |
| `plugin-manager.service.ts` | `register` / `bootstrap` / map produit → route |
| `merge-plugin-routes.ts` | Injecte les routes sous `/app` |
| `index.ts` | Barrel |

Contrat :

```ts
export abstract class CatalogPlugin {
  abstract readonly id: string;
  abstract readonly name: string;

  routes(): PluginRoute[];            // paths relatifs sous /app
  services(): PluginServiceEntry[];   // nav / home / Services
  capabilities(): PluginCapability[]; // codes produit payment-2
  initialize(): Promise<void>;
}
```

`PluginServiceEntry` typique :

```ts
{
  id: 'bills',
  label: 'Factures',
  sub: 'Facturiers et échéances',
  icon: 'pi pi-file',
  route: '/app/bills',
  group: 'Paiements',
  nav: true,
  showOnHome: true,
  quickAction: true,
  featured: true,
  order: 20
  // agent : audiences?: ['AGENT' | 'MERCHANT']
}
```

### 2.2 Catalogue shell vs plugins

Séparer clairement :

- **Shell** (routes fixes dans `app.routes.ts`) : login, dashboard, services, settings, admin…
- **Plugins** (montés au bootstrap) : virements, factures, SWIFT, guichet, POS…

Au bootstrap du `PluginManager` :

```ts
setPluginFeatures(pluginManager.servicesAsFeatures());
// FEATURES = SHELL_FEATURES + plugins
```

Helpers nav / home / Services lisent ce catalogue fusionné.

### 2.3 Bootstrap — `app.config.ts`

```ts
function bootstrapPlugins(plugins: PluginManagerService, router: Router) {
  return async () => {
    plugins.register(new TransferPlugin());
    plugins.register(new BillPaymentPlugin());
    // …

    await plugins.bootstrap();
    router.resetConfig(mergePluginRoutes(routes, plugins.routes()));
  };
}

// providers :
{
  provide: APP_INITIALIZER,
  useFactory: bootstrapPlugins,
  deps: [PluginManagerService, Router],
  multi: true
}
```

`app.routes.ts` ne déclare **que** le shell. Les paths métier viennent des plugins.

### 2.4 Créer un nouveau plugin

```
src/app/plugins/<id>/
  <id>.plugin.ts
  product.ts                 # code produit payment-2
  pages/<id>.page.ts         # ou import depuis feature/
```

Exemple (`bill-payment`) :

```ts
export class BillPaymentPlugin extends CatalogPlugin {
  readonly id = 'bill-payment';
  readonly name = 'Paiement de factures';

  override routes() {
    return [{
      path: 'bills',
      loadComponent: () =>
        import('../../feature/bills/bills.page').then(m => m.BillsPage)
    }];
  }

  override services() {
    return [{
      id: 'bills',
      label: 'Factures',
      sub: 'Facturiers et échéances',
      icon: 'pi pi-file',
      route: '/app/bills',
      group: 'Paiements',
      nav: true,
      showOnHome: true,
      order: 20
    }];
  }

  override capabilities() {
    return [{
      id: 'BILL_PAYMENT',
      aliases: ['PAIEMENT_FACTURE'],
      route: '/app/bills',
      icon: 'pi pi-file'
    }];
  }
}
```

Puis **une ligne** dans `bootstrapPlugins` :

```ts
plugins.register(new BillPaymentPlugin());
```

Ne **pas** ajouter la route dans `app.routes.ts`.

### 2.5 Checklist plugin

```
[ ] Dossier src/app/plugins/<id>/
[ ] <id>.plugin.ts extends CatalogPlugin
[ ] product.ts (code payment-2 si applicable)
[ ] Page standalone
[ ] routes() + services() + capabilities()
[ ] register() dans APP_INITIALIZER
[ ] Smoke : URL directe + tuile home + Services
[ ] ng build
```

---

## 3. Intégrer payment-2

### 3.1 Prérequis runtime

1. payment-2 démarré sur `http://127.0.0.1:8080`
2. Health : `GET /actuator/health` → `{"status":"UP"}`
3. Keycloak démarré (`docker compose up -d keycloak` dans payment-2, realm `payment` sur
   `http://localhost:8180`). Comptes de démo : `jean` / `Jean@1234`, `paul` / `Paul@1234`,
   `marie` / `Marie@1234` (voir `payment-2/keycloak/README.md`).

### 3.2 Proxy Angular (CORS)

Le navigateur envoie `Origin: http://127.0.0.1:<port>`. Proxifié vers payment-2, Spring CORS peut répondre **403 Invalid CORS request**.

Utiliser un `proxy.conf.js` (pas seulement un JSON) :

```js
module.exports = {
  '/api': {
    target: 'http://127.0.0.1:8080',
    secure: false,
    changeOrigin: true,
    configure(proxy) {
      proxy.on('proxyReq', (proxyReq) => {
        proxyReq.removeHeader('origin');
        proxyReq.removeHeader('referer');
      });
    }
  }
};
```

```bash
ng serve --port 4210 --host 127.0.0.1 --proxy-config proxy.conf.js
```

Environnement :

```ts
export const environment = {
  apiBaseUrl: '/api/v1',
  gatewayBaseUrl: '/api/v1/gateway',
  keycloak: { url: 'http://localhost:8180', realm: 'payment', clientId: 'web-app-corporate' }
};
```

### 3.3 Auth Keycloak

**Ne jamais** utiliser un jeton factice `demo-*` ni d'identifiants en dur pour le gateway.

`keycloak-js` est initialisé dans `main.ts` (`core/auth/keycloak.ts`, Authorization Code + PKCE).
La page de login appelle `AuthService.login()`, qui redirige vers Keycloak. L'interceptor obtient
un token frais via `AuthService.validToken()` (`updateToken(30)`).

Interceptor HTTP :

```http
Authorization: Bearer <accessToken>
X-Access-Channel: WEB
```

| App | `channel` / `accessChannel` | `audience` / `productAudience` |
|-----|-----------------------------|--------------------------------|
| Corporate | `WEB` | `CORPORATE` |
| Retail mobile | `MOBILE` | `RETAIL` |
| Agent / Marchand | `WEB` (ou canal dédié) | `AGENT` / `MERCHANT` |

### 3.4 Client API — `Payment2ApiClient`

Méthodes indispensables :

| Méthode | Endpoint |
|---------|----------|
| `getProductCatalog(code, { channel })` | `GET /gateway/products/{code}/catalog` |
| `startProduct(code, body)` | `POST /gateway/products/{code}` |
| `startBillPayment(body)` | `POST /gateway/bill-payment` |
| `listTransferDestinations()` | `GET /gateway/transfer-destinations` |
| `listBillers` / `listBillerProducts` | `GET /gateway/billers…` |
| `submitGatewayAction(id, action, data)` | `POST /gateway/payments/{id}/actions` |
| `getGatewayPayment(id)` | `GET /gateway/payments/{id}` |

Types d’écran : voir `shared/models/gateway.models.ts` (`IntegrationScreen`).

### 3.5 Parcours type dans une page plugin

```
1. session.start(displayJourney)     // chrome local : GATEWAY → PIN → RESULT
2. getProductCatalog(PRODUCT_CODE)   // payment-2
3. UI de sélection (compte / dest / facturier)
4. startProduct / startBillPayment   // → IntegrationScreen
5. driver.drive(screen)              // FORM / OTP / WAIT / SUCCESS
6. SUBMIT_FORM / SUBMIT_OTP
```

| Responsabilité | Qui |
|----------------|-----|
| Sélection intro, layout desktop/mobile | App |
| `formKey`, champs, enchaînement, `paymentId` | payment-2 |
| Rendu FORM / OTP | Composant journey + driver |

Références d’implémentation :

- Driver : `web-app-corporate/src/app/core/journey/gateway-screen-driver.service.ts`
- Journey UI : `web-app-corporate/src/app/shared/gateway-journey.component.ts`
- Ex. virement : `feature/transfers/transfers.page.ts`
- Ex. factures : `feature/bills/bills.page.ts`
- Ex. SWIFT : `feature/transfers/swift.page.ts`

### 3.6 Bodies de démarrage

**Transfert / SWIFT / RTGS**

```ts
startProduct('ACCOUNT_TRANSFER' /* | 'SWIFT' | 'RTGS' */, {
  provider: 'CORIS_BANK',              // rail SOURCE
  destinationProvider: 'CORIS_BANK',   // ou CORIS_BANK_INTL pour SWIFT
  currency: 'XOF',
  customerReference: `WEB-TRF-${Date.now()}`,
  idempotencyKey: attemptId,           // UUID stable pour la tentative
  channel: 'WEB',
  accessChannel: 'WEB',
  audience: 'CORPORATE',
  productAudience: 'CORPORATE'
});
```

**Facture**

```ts
startBillPayment({
  billerCode: 'SONABEL',
  productCode: 'PREPAID',              // code du produit facturier (!= BILL_PAYMENT)
  currency: 'XOF',
  customerReference: `WEB-BILL-${Date.now()}`,
  idempotencyKey: attemptId,
  channel: 'WEB',
  accessChannel: 'WEB',
  audience: 'CORPORATE',
  productAudience: 'CORPORATE'
});
```

> `productCode` facture = entrée de `GET /gateway/billers/{code}/products`, pas le code catalogue `BILL_PAYMENT`.

### 3.7 Actions gateway

| Action | Quand |
|--------|--------|
| `SUBMIT_FORM` | Validation du formulaire IntegrationScreen |
| `SUBMIT_OTP` | Corps `{ otp: "…" }` |

Le `paymentId` est dans `meta.paymentId` (ex. `PAY-20260922-…`).

---

## 4. Matrice produits payment-2

| Produit | Start | Sélection avant start |
|---------|-------|------------------------|
| `ACCOUNT_TRANSFER` | `startProduct` | Compte + destination |
| `SWIFT` | `startProduct` | Compte + banque (`participantKind=BANK`) |
| `RTGS` | `startProduct` | Compte + banque |
| `BILL_PAYMENT` | `startBillPayment` | Facturier → produit |
| `PAIEMENT_EN_MASSE` | selon casting | Lot / CSV (souvent démo locale + code produit) |

Vérifier côté payment-2 que le produit est publié pour le **bon channel** et la **bonne audience** (sinon catalogue vide / start en erreur).

---

## 5. Ordre d’implémentation recommandé

1. Proxy + login JWT + interceptor  
2. SDK plugin + un plugin « hello » (route + tuile)  
3. `Payment2ApiClient` + driver + composant journey  
4. Premier parcours réel (`ACCOUNT_TRANSFER` ou `BILL_PAYMENT`)  
5. `capabilities()` → deep-link depuis historique / notifications  
6. Ajouter les autres plugins un par un  

---

## 6. Pièges fréquents

| Symptôme | Cause | Fix |
|----------|--------|-----|
| « Impossible d’obtenir un jeton » + 403 | CORS : `Origin` proxifié | `proxy.conf.js` retire `origin` / `referer` |
| Catalogue / start en 401 | Token `demo-*`, absent ou d'un autre issuer | Se reconnecter via Keycloak ; vérifier `KEYCLOAK_ISSUER` côté payment-2 |
| Catalogue vide | Mauvais `channel` / audience | Aligner WEB + CORPORATE (ou MOBILE + RETAIL) |
| Formulaire incohérent | Mauvais `provider` / `destinationProvider` | Rails du casting payment-2 |
| Facture erreur technique | Mauvais `productCode` | Utiliser `/billers/{}/products` |
| Route 404 après ajout plugin | Oubli `register` / merge | Vérifier `APP_INITIALIZER` |
| Ancien token en localStorage | Session périmée | Logout / purger les jetons `demo-*` |

---

## 7. Smoke tests manuels

```bash
# Health
curl -s http://127.0.0.1:8080/actuator/health

# Token Keycloak (client de dev, password grant)
TOKEN=$(curl -s -d client_id=payment-dev-tools -d grant_type=password -d scope=openid \
  -d username=jean -d 'password=Jean@1234' \
  http://localhost:8180/realms/payment/protocol/openid-connect/token | jq -r .access_token)

# Catalogue
curl -s "http://127.0.0.1:4210/api/v1/gateway/products/ACCOUNT_TRANSFER/catalog?channel=WEB" \
  -H "Authorization: Bearer $TOKEN" -H "X-Access-Channel: WEB"

# Start
curl -s -X POST http://127.0.0.1:4210/api/v1/gateway/products/ACCOUNT_TRANSFER \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -H "X-Access-Channel: WEB" \
  -d '{"provider":"CORIS_BANK","destinationProvider":"CORIS_BANK","currency":"XOF","channel":"WEB","accessChannel":"WEB","audience":"CORPORATE","productAudience":"CORPORATE","idempotencyKey":"smoke-1"}'
```

Attendu au start : `type: FORM`, champs, `meta.paymentId`.

---

## 8. Où copier dans ce monorepo

| Besoin | Chemin |
|--------|--------|
| SDK plugin web | `web-app-corporate/src/app/core/plugin/` |
| Dual audience | `web-app-agent/src/app/core/plugin/` + `audiences` |
| Page virement | `web-app-corporate/src/app/feature/transfers/` |
| Page factures | `web-app-corporate/src/app/feature/bills/` |
| Page SWIFT | `web-app-corporate/src/app/feature/transfers/swift.page.ts` |
| Driver + journey UI | `core/journey/` + `shared/gateway-journey.component.ts` |
| Client API | `web-app-corporate/src/app/core/api/payment2-api.client.ts` |
| Guide plugin mobile | `mobile-app/docs/GUIDE-NOUVEAU-PLUGIN.md` |
| Proxy CORS | `web-app-corporate/proxy.conf.js` |

---

## 9. Résumé

| Couche | Responsabilité |
|--------|----------------|
| **Plugin** | Ownership : route, nav/home, `productCode` |
| **Page plugin** | Intro UI + appels gateway + rendu journey |
| **payment-2** | Catalogue, casting, formulaires, OTP, état paiement |

**Plugin = ownership.**  
**payment-2 = moteur de parcours.**
