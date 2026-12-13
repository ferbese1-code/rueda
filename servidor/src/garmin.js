/* Garmin Connect · API personal: salidas (resúmenes) y salud diaria.
   Solo lectura. La clave personal se guarda como secreto (GARMIN_API_KEY) en Cloudflare. */
import { ajuste, fijarAjuste, anotar, local, hoyLocal, sumarDias, ZONA_DEF } from './util.js';
import { DURS } from './analisis.js';

const TOKEN_PATH = '/personalapitoken-service/personal-api/personal-api-key/token';
const base = env => (env.GARMIN_BASE || 'https://personal.connectapi.garmin.com').replace(/\/$/, '');

function caducidadJwt(tok) {
  try {
    const p = tok.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(p + '='.repeat((4 - (p.length % 4)) % 4))).exp * 1000;
  } catch (e) { return Date.now() + 20 * 3600 * 1000; }
}

async function token(env, forzar = false) {
  const c = await ajuste(env, 'garmin_token', null);
  if (!forzar && c && c.t && c.exp - Date.now() > 3600 * 1000) return c.t;
  const r = await fetch(base(env) + TOKEN_PATH, { method: 'POST', headers: { Authorization: 'ApiKey ' + env.GARMIN_API_KEY } });
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'Garmin no acepta la clave personal (¿caducada o mal copiada?)' : 'Garmin respondió ' + r.status + ' al pedir el acceso');
  const t = (await r.text()).trim().replace(/^"|"$/g, '');
  await fijarAjuste(env, 'garmin_token', { t, exp: caducidadJwt(t) });
  return t;
}

async function gget(env, ruta, params) {
  const u = new URL(base(env) + ruta);
  if (params) Object.entries(params).forEach(([k, v]) => v != null && u.searchParams.set(k, String(v)));
  let tok = await token(env);
  let r = await fetch(u, { headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json' } });
  if (r.status === 401) { tok = await token(env, true); r = await fetch(u, { headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json' } }); }
  if (r.status === 404 || r.status === 204) return null;
  if (!r.ok) throw new Error(`Garmin ${r.status} en ${ruta.split('/')[1]}`);
  const txt = await r.text();
  return txt ? JSON.parse(txt) : null;
}

/* ---------- Actividades ---------- */
const num = (...v) => { for (const x of v) if (x != null && x !== '' && isFinite(x)) return Number(x); return null; };

export function deporteDe(typeKey) {
  const k = String(typeKey || '').toLowerCase();
  if (/virtual|indoor_cycling|indoor_biking|trainer/.test(k)) return { deporte: 'ciclismo', rodillo: 1 };
  if (/cycl|bik|gravel|mountain|road/.test(k)) return { deporte: 'ciclismo', rodillo: 0 };
  if (/swim/.test(k)) return { deporte: 'natacion', rodillo: 0 };
  if (/run/.test(k)) return { deporte: 'carrera', rodillo: /treadmill|indoor/.test(k) ? 1 : 0 };
  if (/strength|gym|fitness/.test(k)) return { deporte: 'fuerza', rodillo: 0 };
  if (/walk|hik/.test(k)) return { deporte: 'caminar', rodillo: 0 };
  return { deporte: 'otro', rodillo: 0 };
}

/* Garmin da las mejores medias como maxAvgPower_<segundos> */
const GARMIN_DURS = [1, 2, 5, 10, 20, 30, 60, 120, 300, 600, 1200, 1800, 3600, 7200, 18000];

/* Recorta el JSON original: fuera listas largas y textos enormes */
function recortar(o, prof = 0) {
  if (Array.isArray(o)) return o.length > 40 ? undefined : o.map(x => recortar(x, prof + 1));
  if (o && typeof o === 'object') {
    if (prof > 3) return undefined;
    const r = {};
    for (const [k, v] of Object.entries(o)) { const x = recortar(v, prof + 1); if (x !== undefined) r[k] = x; }
    return r;
  }
  if (typeof o === 'string' && o.length > 300) return undefined;
  return o;
}

export function actividadGarmin(a, zona = ZONA_DEF) {
  const id = String(a.activityId);
  const type = a.activityType && (a.activityType.typeKey || a.activityType.key) || a.activityTypeKey || a.sportType;
  const { deporte, rodillo } = deporteDe(type);
  let ini = num(a.beginTimestamp, a.startTimeInSeconds && a.startTimeInSeconds * 1000);
  if (!ini && a.startTimeGMT) ini = Date.parse(String(a.startTimeGMT).replace(' ', 'T') + 'Z');
  if (!ini && a.startTimeLocal) ini = Date.parse(String(a.startTimeLocal).replace(' ', 'T'));
  const l = local(ini, zona);
  const mejores = {};
  for (const d of GARMIN_DURS) { const w = num(a['maxAvgPower_' + d]); if (w && DURS.includes(d)) mejores[d] = w; }
  if (!mejores[1200] && num(a.max20MinPower)) mejores[1200] = num(a.max20MinPower);
  const zonasPot = [1, 2, 3, 4, 5, 6, 7].map(i => num(a['powerTimeInZone_' + i])).filter(x => x != null);
  const zonasFc = [1, 2, 3, 4, 5].map(i => num(a['hrTimeInZone_' + i])).filter(x => x != null);
  const resumen = {
    mejores: Object.keys(mejores).length ? mejores : undefined,
    zonas_potencia_garmin_s: zonasPot.length ? zonasPot : undefined,
    zonas_fc_garmin_s: zonasFc.length ? zonasFc : undefined,
    tss_garmin: num(a.trainingStressScore), if_garmin: num(a.intensityFactor),
    efecto_aerobico: num(a.aerobicTrainingEffect), efecto_anaerobico: num(a.anaerobicTrainingEffect),
    tipo_garmin: type || null, dispositivo: a.deviceName || a.manufacturer || null
  };
  const potMedia = num(a.averagePower, a.avgPower);
  return {
    id: 'garmin:' + id, fuente: 'garmin', inicio_utc: ini, inicio_local: l.hora, fecha: l.fecha, deporte, rodillo,
    nombre: a.activityName || null,
    duracion_s: num(a.duration, a.elapsedDuration), movimiento_s: num(a.movingDuration, a.duration),
    distancia_m: num(a.distance), desnivel_m: num(a.elevationGain),
    pot_media: potMedia, pot_np: num(a.normPower, a.normalizedPower), pot_max: num(a.maxPower),
    potencia_de: potMedia ? 'garmin' : null,
    fc_media: num(a.averageHR, a.averageHeartRate), fc_max: num(a.maxHR, a.maxHeartRate),
    cadencia: num(a.averageBikingCadenceInRevPerMinute, a.averageRunningCadenceInStepsPerMinute, a.averageSwimCadenceInStrokesPerMinute),
    kj: potMedia && num(a.movingDuration, a.duration) ? potMedia * num(a.movingDuration, a.duration) / 1000 : null,
    calorias: num(a.calories),
    resumen: JSON.stringify(resumen), bruto: JSON.stringify(recortar(a))
  };
}

const COLS = ['id', 'fuente', 'inicio_utc', 'inicio_local', 'fecha', 'deporte', 'rodillo', 'nombre', 'duracion_s', 'movimiento_s', 'distancia_m', 'desnivel_m',
  'pot_media', 'pot_np', 'pot_max', 'potencia_de', 'fc_media', 'fc_max', 'cadencia', 'kj', 'calorias', 'resumen', 'bruto'];
export function upsertActividad(env, f) {
  const now = Date.now();
  const sets = COLS.filter(c => c !== 'id').map(c => `${c} = excluded.${c}`).join(', ');
  return env.DB.prepare(`INSERT INTO actividades (${COLS.join(', ')}, creada, actualizada) VALUES (${COLS.map(() => '?').join(', ')}, ?, ?)
    ON CONFLICT(id) DO UPDATE SET ${sets}, actualizada = excluded.actualizada`)
    .bind(...COLS.map(c => (f[c] === undefined ? null : f[c])), now, now);
}

/* Marca duplicados: una salida de rodillo grabada a la vez en la app y en el Garmin cuenta una sola vez (manda la de la app) */
export async function marcarDuplicados(env, desdeMs) {
  await env.DB.prepare(`UPDATE actividades AS g SET duplicada_de = (
      SELECT r.id FROM actividades r WHERE r.fuente = 'rueda' AND ABS(r.inicio_utc - g.inicio_utc) < 15 * 60000 LIMIT 1)
    WHERE g.fuente = 'garmin' AND g.deporte = 'ciclismo' AND g.inicio_utc >= ?`).bind(desdeMs).run();
}

/* ---------- Salud ---------- */
function filas(x) {
  // Encuentra la lista de días en respuestas con formas distintas
  if (Array.isArray(x)) return x;
  if (x && typeof x === 'object') for (const v of Object.values(x)) if (Array.isArray(v) && v.length && typeof v[0] === 'object') return v;
  return x && typeof x === 'object' ? [x] : [];
}
const fechaDe = o => { const f = o.calendarDate || o.summaryDate || o.date || o.cdate || (o.dailySleepDTO && o.dailySleepDTO.calendarDate); return typeof f === 'string' ? f.slice(0, 10) : null; };

async function guardarSalud(env, por) {
  const now = Date.now(), stm = [];
  for (const [fecha, d] of por) {
    stm.push(env.DB.prepare(`INSERT INTO salud (fecha, sueno_s, sueno_puntos, vfc, fc_reposo, peso_kg, pasos, estres, datos, actualizada) VALUES (?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(fecha) DO UPDATE SET sueno_s = COALESCE(excluded.sueno_s, sueno_s), sueno_puntos = COALESCE(excluded.sueno_puntos, sueno_puntos),
        vfc = COALESCE(excluded.vfc, vfc), fc_reposo = COALESCE(excluded.fc_reposo, fc_reposo), peso_kg = COALESCE(excluded.peso_kg, peso_kg),
        pasos = COALESCE(excluded.pasos, pasos), estres = COALESCE(excluded.estres, estres), datos = excluded.datos, actualizada = excluded.actualizada`)
      .bind(fecha, d.sueno_s ?? null, d.sueno_puntos ?? null, d.vfc ?? null, d.fc_reposo ?? null, d.peso_kg ?? null, d.pasos ?? null, d.estres ?? null, JSON.stringify(d.datos || {}).slice(0, 20000), now));
  }
  if (stm.length) await env.DB.batch(stm);
}

async function sincronizarSalud(env, desde, hasta, errores) {
  const por = new Map(), dia = f => { if (!por.has(f)) por.set(f, { datos: {} }); return por.get(f); };
  const intenta = async (nombre, fn) => { try { await fn(); } catch (e) { errores.push(nombre + ': ' + e.message); } };
  await intenta('sueño', async () => {
    for (const o of filas(await gget(env, '/sleep-service/sleep/dailySleepSummariesByDate', { startDate: desde, endDate: hasta }))) {
      const s = o.dailySleepDTO || o, f = fechaDe(o) || fechaDe(s); if (!f) continue;
      const d = dia(f);
      d.sueno_s = num(s.sleepTimeSeconds, s.totalSleepSeconds, s.sleepTimeInSeconds);
      d.sueno_puntos = num(s.sleepScores && s.sleepScores.overall && s.sleepScores.overall.value, s.overallSleepScore, s.sleepScore);
      d.datos.sueno = recortar(s);
    }
  });
  await intenta('vfc', async () => {
    for (const o of filas(await gget(env, `/hrv-service/hrv/daily/${desde}/${hasta}`))) {
      const f = fechaDe(o); if (!f) continue;
      const d = dia(f); d.vfc = num(o.lastNightAvg, o.lastNight, o.weeklyAvg); d.datos.vfc = recortar(o);
    }
  });
  await intenta('resumen diario', async () => {
    for (const o of filas(await gget(env, '/usersummary-service/v2/dailysummaries', { startDate: desde, endDate: hasta }))) {
      const f = fechaDe(o); if (!f) continue;
      const d = dia(f);
      d.fc_reposo = num(o.restingHeartRate, o.restingHeartRateValue);
      d.pasos = num(o.totalSteps, o.steps);
      d.estres = num(o.averageStressLevel, o.stressLevel);
      d.datos.dia = recortar(o);
    }
  });
  await intenta('peso', async () => {
    for (const o of filas(await gget(env, `/weight-service/weight/range/${desde}/${hasta}`, { includeAll: 'true' }))) {
      const lw = o.latestWeight || (Array.isArray(o.allWeightMetrics) && o.allWeightMetrics[0]) || o;
      const f = fechaDe(o) || fechaDe(lw); let w = num(lw.weight, o.weight); if (!f || !w) continue;
      if (w > 1000) w = w / 1000; // Garmin da gramos
      const d = dia(f); d.peso_kg = Math.round(w * 10) / 10;
    }
  });
  await guardarSalud(env, por);
  return por.size;
}

/* ---------- Sincronización completa ---------- */
export async function sincronizarGarmin(env, { desde: desdeQ, hasta: hastaQ } = {}) {
  const zona = env.ZONA || ZONA_DEF;
  if (!env.GARMIN_API_KEY) return { ok: false, motivo: 'Falta la clave personal de Garmin (secreto GARMIN_API_KEY en Cloudflare).' };
  const hoy = hoyLocal(zona), ultima = await ajuste(env, 'garmin_ultima_fecha', null);
  const desde = desdeQ || (ultima ? sumarDias(ultima, -3) : sumarDias(hoy, -30)), hasta = hastaQ || hoy;
  const errores = []; let nuevas = 0, vistas = 0, dias = 0;
  try {
    // Actividades: de 50 en 50
    for (let start = 0; start < 500; start += 50) {
      const lista = filas(await gget(env, '/activitylist-service/activities/search/activities', { start, limit: 50, startDate: desde, endDate: hasta }));
      if (!lista.length) break;
      const ids = lista.map(a => 'garmin:' + a.activityId);
      const ya = new Set((await env.DB.prepare(`SELECT id FROM actividades WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all()).results.map(r => r.id));
      await env.DB.batch(lista.filter(a => a.activityId).map(a => upsertActividad(env, actividadGarmin(a, zona))));
      vistas += lista.length; nuevas += ids.filter(i => !ya.has(i)).length;
      if (lista.length < 50) break;
    }
    await marcarDuplicados(env, Date.parse(desde + 'T00:00:00Z') - 86400000);
  } catch (e) { errores.push('actividades: ' + e.message); }
  // Salud: como mucho 31 días por llamada
  for (let a = desde; a <= hasta; a = sumarDias(a, 31)) {
    const b = sumarDias(a, 30) < hasta ? sumarDias(a, 30) : hasta;
    dias += await sincronizarSalud(env, a, b, errores);
  }
  const ok = !errores.length || nuevas > 0 || vistas > 0;
  if (!errores.some(x => x.startsWith('actividades'))) await fijarAjuste(env, 'garmin_ultima_fecha', hasta);
  await fijarAjuste(env, 'garmin_ultima_sync', { t: Date.now(), nuevas, vistas, dias, errores: errores.slice(0, 5) });
  await anotar(env, 'garmin', ok && !errores.length, `${nuevas} nuevas, ${vistas} vistas, ${dias} días de salud${errores.length ? ' · ' + errores.join(' | ') : ''}`);
  return { ok: !errores.length, desde, hasta, actividades_nuevas: nuevas, actividades_vistas: vistas, dias_salud: dias, errores };
}
