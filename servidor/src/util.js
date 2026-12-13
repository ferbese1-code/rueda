/* Utilidades comunes del servidor */

export const ZONA_DEF = 'Europe/Madrid';

export const json = (obj, status = 200, headers = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers } });

/* Fecha y hora locales (AAAA-MM-DD y AAAA-MM-DDTHH:MM:SS) de un instante en milisegundos */
export function local(ms, zona = ZONA_DEF) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  const fecha = `${p.year}-${p.month}-${p.day}`;
  return { fecha, hora: `${fecha}T${p.hour}:${p.minute}:${p.second}` };
}
export const hoyLocal = (zona = ZONA_DEF) => local(Date.now(), zona).fecha;
export function sumarDias(fecha, n) {
  const d = new Date(fecha + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const esFecha = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

/* Ajustes (clave → JSON) */
export async function ajuste(env, clave, def = null) {
  const r = await env.DB.prepare('SELECT valor FROM ajustes WHERE clave = ?').bind(clave).first();
  if (!r || r.valor == null) return def;
  try { return JSON.parse(r.valor); } catch (e) { return def; }
}
export async function fijarAjuste(env, clave, valor) {
  await env.DB.prepare('INSERT INTO ajustes (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor')
    .bind(clave, JSON.stringify(valor)).run();
}

export async function anotar(env, tipo, ok, texto) {
  try {
    await env.DB.prepare('INSERT INTO registro (t, tipo, ok, texto) VALUES (?, ?, ?, ?)').bind(Date.now(), tipo, ok ? 1 : 0, String(texto || '').slice(0, 300)).run();
    await env.DB.prepare('DELETE FROM registro WHERE id NOT IN (SELECT id FROM registro ORDER BY id DESC LIMIT 200)').run();
  } catch (e) { /* el registro nunca debe romper nada */ }
}

/* Comparación de secretos sin pistas de tiempo */
export async function igualSeguro(a, b) {
  const ea = new TextEncoder().encode(String(a || '')), eb = new TextEncoder().encode(String(b || ''));
  const [ha, hb] = await Promise.all([crypto.subtle.digest('SHA-256', ea), crypto.subtle.digest('SHA-256', eb)]);
  return crypto.subtle.timingSafeEqual(ha, hb) && ea.length === eb.length;
}

/* Freno a quien prueba contraseñas: 10 fallos en 15 minutos por IP */
const ip = req => req.headers.get('CF-Connecting-IP') || 'local';
export async function bloqueado(env, req) {
  const n = parseInt(await env.OAUTH_KV.get('fallos:' + ip(req)) || '0', 10);
  return n >= 10;
}
export async function fallo(env, req) {
  const k = 'fallos:' + ip(req), n = parseInt(await env.OAUTH_KV.get(k) || '0', 10) + 1;
  await env.OAUTH_KV.put(k, String(n), { expirationTtl: 900 });
}

/* gzip de texto (para las series) */
export async function gzip(texto) {
  const s = new Blob([texto]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
export async function gunzip(bytes) {
  // D1 devuelve los BLOB como lista de números
  if (Array.isArray(bytes)) bytes = new Uint8Array(bytes);
  else if (bytes instanceof ArrayBuffer) bytes = new Uint8Array(bytes);
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(s).text();
}
export function deBase64(b64) {
  const bin = atob(b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export const redondear = (x, d = 0) => (x == null || !isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d);
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
