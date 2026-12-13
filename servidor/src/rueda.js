/* Recepción de salidas desde la app del rodillo (Rueda).
   La app ya manda los cálculos hechos (medias, mejores potencias, bloques); aquí solo se guarda. */
import { json, igualSeguro, bloqueado, fallo, deBase64, local, ajuste, fijarAjuste, anotar, ZONA_DEF } from './util.js';
import { upsertActividad, marcarDuplicados } from './garmin.js';
import { DURS } from './analisis.js';

const ORIGENES = [/^https:\/\/ferbese1-code\.github\.io$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
export function cors(req) {
  const o = req.headers.get('Origin') || '';
  if (!ORIGENES.some(r => r.test(o))) return {};
  return { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
}

async function autorizada(req, env) {
  if (!env.CLAVE) return { ok: false, r: json({ error: 'El servidor aún no tiene contraseña (secreto CLAVE).' }, 503, cors(req)) };
  if (await bloqueado(env, req)) return { ok: false, r: json({ error: 'Demasiados intentos fallidos. Espera 15 minutos.' }, 429, cors(req)) };
  const h = req.headers.get('Authorization') || '';
  if (!h.startsWith('Bearer ') || !(await igualSeguro(h.slice(7), env.CLAVE))) {
    await fallo(env, req);
    return { ok: false, r: json({ error: 'Contraseña incorrecta' }, 401, cors(req)) };
  }
  return { ok: true };
}

const n = x => (x == null || x === '' || !isFinite(x) ? null : Number(x));
function mejores(m) {
  if (!m || typeof m !== 'object') return undefined;
  const o = {}; for (const d of DURS) if (n(m[d])) o[d] = Math.round(n(m[d]));
  return Object.keys(o).length ? o : undefined;
}

export async function recibirRueda(req, env) {
  const a = await autorizada(req, env); if (!a.ok) return a.r;
  let b; try { b = await req.json(); } catch (e) { return json({ error: 'JSON no válido' }, 400, cors(req)); }
  const s = b && b.salida;
  if (!s || !s.id || !n(s.inicio)) return json({ error: 'Falta la salida' }, 400, cors(req));
  const zona = env.ZONA || ZONA_DEF, l = local(n(s.inicio), zona);
  const fav = s.favero && n(s.favero.n) ? s.favero : null;
  const dur = n(s.duracion) || 0;
  // Si los Favero estaban conectados casi toda la salida, sus vatios mandan (iguales que en exterior)
  const usaFavero = fav && dur && n(fav.n) >= dur * 0.8 && n(fav.np);
  const resumen = {
    entrenamiento: s.entrenamiento || null, ruta: s.ruta || null, test: s.test || null,
    ftp_app: n(s.ftp_app), peso_app: n(s.peso),
    mejores: usaFavero ? mejores(s.mejores_favero) : undefined,
    mejores_rodillo: mejores(s.mejores),
    favero: fav ? { segundos: n(fav.n), media_favero: n(fav.media), media_rodillo: n(fav.rodillo), np_favero: n(fav.np), diferencia_rodillo_pct: n(fav.dif) != null ? Math.round(n(fav.dif) * 1000) / 10 : null } : undefined,
    bloques: Array.isArray(s.bloques) ? s.bloques.slice(0, 200).map(x => ({ dur: n(x.dur), objetivo: n(x.tg), rodillo: n(x.p), favero: n(x.pp), fc: n(x.hr) })) : undefined,
    descripcion: typeof s.descripcion === 'string' ? s.descripcion.slice(0, 4000) : undefined
  };
  const fila = {
    id: 'rueda:' + String(s.id).slice(0, 40), fuente: 'rueda', inicio_utc: n(s.inicio), inicio_local: l.hora, fecha: l.fecha,
    deporte: 'ciclismo', rodillo: 1, nombre: String(s.nombre || s.entrenamiento || 'Rodillo').slice(0, 120),
    duracion_s: dur, movimiento_s: dur, distancia_m: n(s.distancia), desnivel_m: n(s.desnivel),
    pot_media: usaFavero ? n(fav.media_total) || n(fav.media) : n(s.media), pot_np: usaFavero ? n(fav.np) : n(s.np), pot_max: n(s.max),
    potencia_de: usaFavero ? 'favero' : 'tacx',
    fc_media: n(s.fc_media), fc_max: n(s.fc_max), cadencia: n(s.cadencia), kj: n(s.kj), calorias: null,
    resumen: JSON.stringify(resumen), bruto: null
  };
  const stm = [upsertActividad(env, fila)];
  if (typeof b.serie_gz === 'string' && b.serie_gz.length < 4_000_000) {
    stm.push(env.DB.prepare('INSERT INTO series (id, datos) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET datos = excluded.datos').bind(fila.id, deBase64(b.serie_gz)));
  }
  await env.DB.batch(stm);
  await marcarDuplicados(env, fila.inicio_utc - 86400000);
  // Calibración: con al menos 10 minutos de pedales a la vez, se actualiza el factor del rodillo (media de las 5 últimas)
  if (fav && n(fav.n) >= 600 && n(fav.dif) != null) {
    const prev = await ajuste(env, 'factor_tacx', { valor: 1, muestras: [] });
    const muestras = (prev.muestras || []).filter(m => m.id !== fila.id).concat([{ id: fila.id, fecha: l.fecha, f: 1 + n(fav.dif) }]).slice(-5);
    const valor = muestras.reduce((x, m) => x + m.f, 0) / muestras.length;
    await fijarAjuste(env, 'factor_tacx', { valor: Math.round(valor * 1000) / 1000, muestras });
  }
  await anotar(env, 'rueda', true, 'salida recibida');
  return json({ ok: true, id: fila.id }, 200, cors(req));
}

/* Para que la app compruebe la conexión */
export async function estadoApp(req, env) {
  const a = await autorizada(req, env); if (!a.ok) return a.r;
  const r = await env.DB.prepare("SELECT COUNT(*) AS n, MAX(inicio_utc) AS ultima FROM actividades WHERE fuente = 'rueda'").first();
  return json({ ok: true, salidas_rodillo: r.n, ultima: r.ultima }, 200, cors(req));
}
