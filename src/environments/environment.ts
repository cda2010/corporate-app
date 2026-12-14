export const environment = {
  production: true,
  apiBaseUrl: '/api/v1',
  gatewayBaseUrl: '/api/v1/gateway',
  appName: 'Coris Corporate',
  /** URL publique de Keycloak en production (doit correspondre à l'issuer configuré côté backend). */
  keycloak: {
    url: 'http://localhost:8180',
    realm: 'payment',
    clientId: 'web-app-corporate'
  }
};
