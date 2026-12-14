export const environment = {
  production: false,
  apiBaseUrl: '/api/v1',
  gatewayBaseUrl: '/api/v1/gateway',
  appName: 'Coris Corporate',
  keycloak: {
    url: 'http://localhost:8180',
    realm: 'payment',
    clientId: 'web-app-corporate'
  }
};
