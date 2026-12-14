/**
 * Proxy Angular → porte API (port 8070).
 * La porte route l'identité, les alias et le reste de /api/v1 vers le moteur.
 * Origin et Referer sont retirés : le navigateur parle à ce serveur, pas aux services.
 */
function stripOrigin(proxy) {
  proxy.on('proxyReq', (proxyReq) => {
    proxyReq.removeHeader('origin');
    proxyReq.removeHeader('referer');
  });
}

module.exports = [
  {
    context: ['/api'],
    target: 'http://127.0.0.1:8070',
    secure: false,
    changeOrigin: true,
    configure: stripOrigin
  }
];
