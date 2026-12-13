/* Página de acceso: para conectar Claude (u otra app) hace falta la contraseña del servidor */
import { AuthorizationError, CimdFetchError } from '@cloudflare/workers-oauth-provider';
import { esc, igualSeguro, bloqueado, fallo } from './util.js';

function pagina({ nombre, dominio, host, local, handle, error }) {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mis datos de entrenamiento · acceso</title>
<style>
body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:#0d1319;color:#e8eef3;margin:0;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:16px}
main{background:#16202a;border:1px solid #2a3846;border-radius:16px;padding:24px;max-width:420px;width:100%}
h1{font-size:22px;margin:0 0 12px}p{color:#b8c4cf;line-height:1.45}b{color:#fff}
input{width:100%;box-sizing:border-box;padding:12px;border-radius:10px;border:1px solid #2a3846;background:#0d1319;color:#fff;font-size:17px;margin:8px 0 14px}
.f{display:flex;gap:10px}button{flex:1;padding:12px;border-radius:10px;border:0;font-weight:600;font-size:16px}
.si{background:#f5b301;color:#111}.no{background:#2a3846;color:#e8eef3}.err{color:#ff8a80;font-weight:600}.av{color:#ffcc80}
</style></head><body><main>
<h1>Mis datos de entrenamiento</h1>
<p><b>${esc(nombre)}</b> quiere leer tus datos${dominio ? ` (publicado por <b>${esc(dominio)}</b>)` : ''}. El acceso se enviará a <b>${esc(host)}</b>.</p>
${local ? '<p class="av">Ese destino es un programa de este mismo ordenador. Sigue solo si acabas de pedir tú la conexión.</p>' : ''}
${error ? `<p class="err">${esc(error)}</p>` : ''}
<form method="post">
<input type="hidden" name="handle" value="${esc(handle)}">
<input type="hidden" name="nombre" value="${esc(nombre)}"><input type="hidden" name="dominio" value="${esc(dominio || '')}"><input type="hidden" name="host" value="${esc(host)}"><input type="hidden" name="local" value="${local ? '1' : ''}">
<label for="c">Contraseña del servidor</label>
<input id="c" type="password" name="clave" autocomplete="current-password" autofocus>
<div class="f"><button class="si" name="decision" value="si">Permitir</button><button class="no" name="decision" value="no">No</button></div>
</form></main></body></html>`;
}

export async function autorizar(req, env) {
  const oauth = env.OAUTH_PROVIDER;
  try {
    if (req.method === 'GET') {
      const ar = await oauth.parseAuthRequest(req);
      const d = await oauth.describeConsent(ar);
      const c = await oauth.beginConsent(ar);
      c.headers.set('Content-Type', 'text/html; charset=utf-8');
      return new Response(pagina({ nombre: d.clientName, dominio: d.clientDomain, host: d.redirectHost, local: d.redirectIsLoopback, handle: c.handle }), { headers: c.headers });
    }
    if (req.method === 'POST') {
      const f = await req.formData(), handle = String(f.get('handle') || '');
      const vista = { nombre: String(f.get('nombre') || ''), dominio: String(f.get('dominio') || ''), host: String(f.get('host') || ''), local: !!f.get('local'), handle };
      const html = (error, status) => new Response(pagina({ ...vista, error }), { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "frame-ancestors 'none'" } });
      if (f.get('decision') !== 'si') {
        const no = await oauth.denyConsent(req, handle);
        return new Response(null, { status: 302, headers: no.headers });
      }
      if (!env.CLAVE) return html('El servidor aún no tiene contraseña: ponla en Cloudflare (secreto CLAVE).', 503);
      if (await bloqueado(env, req)) return html('Demasiados intentos fallidos. Espera 15 minutos.', 429);
      if (!(await igualSeguro(f.get('clave'), env.CLAVE))) { await fallo(env, req); return html('Contraseña incorrecta.', 401); }
      const ok = await oauth.approveConsent(req, handle, { scope: ['datos'] });
      const { redirectTo } = await oauth.completeAuthorization({ request: ok.request, userId: 'fernando', metadata: {}, scope: ok.request.scope, props: { usuario: 'fernando' } });
      ok.headers.set('Location', redirectTo);
      return new Response(null, { status: 302, headers: ok.headers });
    }
    return new Response(null, { status: 405 });
  } catch (e) {
    if (e instanceof AuthorizationError && e.redirectTo) return Response.redirect(e.redirectTo, 302);
    if (e instanceof AuthorizationError || e instanceof CimdFetchError) {
      const m = e instanceof AuthorizationError ? e.description : 'No se ha podido comprobar la aplicación.';
      return new Response('No se puede continuar: ' + m + '. Vuelve a Claude y pulsa Conectar otra vez.', { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
    throw e;
  }
}
