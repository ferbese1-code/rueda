/* Rueda · mis datos de entrenamiento
   - /mcp            conector para Claude (con acceso por contraseña, OAuth)
   - /api/rueda      la app del rodillo envía cada salida (contraseña del servidor)
   - /api/estado     la app comprueba la conexión
   - cada 3 horas    trae de Garmin las actividades y la salud */
import { OAuthProvider } from '@cloudflare/workers-oauth-provider';
import { manejarMcp } from './mcp.js';
import { autorizar } from './autorizar.js';
import { recibirRueda, estadoApp, cors } from './rueda.js';
import { sincronizarGarmin } from './garmin.js';

async function rutas(req, env) {
  const u = new URL(req.url);
  if (u.pathname === '/authorize') return autorizar(req, env);
  if (u.pathname.startsWith('/api/')) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
    if (u.pathname === '/api/rueda' && req.method === 'POST') return recibirRueda(req, env);
    if (u.pathname === '/api/estado' && req.method === 'GET') return estadoApp(req, env);
    return new Response('No encontrado', { status: 404, headers: cors(req) });
  }
  if (u.pathname === '/') {
    return new Response('Mis datos de entrenamiento · servidor privado. Para Claude, usa la dirección ' + u.origin + '/mcp', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
  return new Response('No encontrado', { status: 404 });
}

const proveedores = new Map();
function proveedor(origin) {
  if (!proveedores.has(origin)) {
    proveedores.set(origin, new OAuthProvider({
      apiRoute: '/mcp',
      apiHandler: { fetch: (req, env) => manejarMcp(req, env) },
      defaultHandler: { fetch: (req, env) => rutas(req, env) },
      authorizeEndpoint: '/authorize',
      tokenEndpoint: '/token',
      clientRegistrationEndpoint: '/register',
      scopesSupported: ['datos'],
      resourceMetadata: { resource: origin + '/mcp', authorization_servers: [origin] },
      accessTokenTTL: 3600,
      refreshTokenTTL: 365 * 86400
    }));
  }
  return proveedores.get(origin);
}

export default {
  fetch(req, env, ctx) { return proveedor(new URL(req.url).origin).fetch(req, env, ctx); },
  async scheduled(ev, env, ctx) { ctx.waitUntil(sincronizarGarmin(env, {})); }
};
