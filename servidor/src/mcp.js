/* Conector MCP (HTTP sin sesión, respuestas JSON) con las herramientas de entrenamiento */
import { json, ajuste, fijarAjuste, hoyLocal, sumarDias, esFecha, gunzip, redondear, ZONA_DEF } from './util.js';
import { DURS, historialFtp, ftpEn, factorTacx, tssDe, pmc, estimarFtp, curvaDe, npEquivalente } from './analisis.js';
import { sincronizarGarmin } from './garmin.js';

const VERSIONES = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const INSTRUCCIONES = `Datos de entrenamiento de Fernando (ciclismo), en su propio servidor.
Fuentes: "rueda" = su app de rodillo (Tacx Flux; si llevaba los pedales Favero Assioma, la potencia es la de los pedales) y "garmin" = Garmin Connect (salidas por fuera con los Favero, natación, etc., y salud diaria).
La potencia de referencia es la de los Favero. Las salidas de rodillo sin pedales se corrigen con el factor Tacx/Favero para la carga.
Carga (TSS) con el FTP vigente cada día (ajustes). Forma: CTL 42 días, ATL 7 días; TSB es la forma al empezar el día.
Fechas en hora de Madrid (AAAA-MM-DD). Las notas del entrenador guardan planes y decisiones entre conversaciones: léelas antes de proponer un plan.`;

/* ---------- Ayudas de consulta ---------- */
const COLS_LISTA = 'id, fuente, fecha, inicio_local, deporte, rodillo, nombre, duracion_s, movimiento_s, distancia_m, desnivel_m, pot_media, pot_np, pot_max, potencia_de, fc_media, fc_max, cadencia, kj, duplicada_de';
async function contexto(env) {
  const [hist, factor, fcUmbral] = await Promise.all([historialFtp(env), factorTacx(env), ajuste(env, 'fc_umbral', null)]);
  return { hist, factor, fcUmbral };
}
function fila(a, cx) {
  const ftp = ftpEn(cx.hist, a.fecha), t = tssDe(a, ftp, cx.factor, cx.fcUmbral);
  return {
    id: a.id, fecha: a.fecha, hora: a.inicio_local ? a.inicio_local.slice(11, 16) : null, fuente: a.fuente, deporte: a.deporte, rodillo: !!a.rodillo,
    nombre: a.nombre, duracion_min: redondear((a.movimiento_s || a.duracion_s || 0) / 60, 1), km: a.distancia_m ? redondear(a.distancia_m / 1000, 1) : null,
    desnivel_m: redondear(a.desnivel_m), pot_media_w: redondear(a.pot_media), np_w: redondear(a.pot_np), np_equivalente_favero_w: redondear(npEquivalente(a, cx.factor)),
    potencia_de: a.potencia_de, fc_media: redondear(a.fc_media), fc_max: redondear(a.fc_max), cadencia: redondear(a.cadencia),
    tss: redondear(t.tss), if: redondear(t.if, 2), carga_por: t.base, ftp_del_dia: ftp, kj: redondear(a.kj), duplicada_de: a.duplicada_de || undefined
  };
}
async function tssPorDia(env, cx, desde) {
  const rs = (await env.DB.prepare(`SELECT ${COLS_LISTA} FROM actividades WHERE fecha >= ? AND duplicada_de IS NULL`).bind(desde).all()).results;
  const m = new Map();
  for (const a of rs) { const t = tssDe(a, ftpEn(cx.hist, a.fecha), cx.factor, cx.fcUmbral).tss; if (t) m.set(a.fecha, (m.get(a.fecha) || 0) + t); }
  return { m, rs };
}
async function primeraFecha(env) {
  const r = await env.DB.prepare('SELECT MIN(fecha) AS f FROM actividades').first();
  return r && r.f ? r.f : hoyLocal();
}

/* ---------- Herramientas ---------- */
const S = (props = {}, req = []) => ({ type: 'object', properties: props, required: req, additionalProperties: false });
const fechaP = d => ({ type: 'string', description: d + ' (AAAA-MM-DD)' });

const HERRAMIENTAS = [
  {
    name: 'resumen_atleta', title: 'Resumen del atleta',
    description: 'Estado actual: FTP (ajustado y estimado con exterior y rodillo), peso, forma (CTL/ATL/TSB), carga de los últimos 7 y 28 días, factor Tacx/Favero y última sincronización con Garmin.',
    inputSchema: S(), lectura: true,
    async run(env) {
      const zona = env.ZONA || ZONA_DEF, hoy = hoyLocal(zona), cx = await contexto(env);
      const { m, rs } = await tssPorDia(env, cx, await primeraFecha(env));
      const serie = pmc(m, (await primeraFecha(env)), hoy), f = serie[serie.length - 1] || {};
      const suma = dias => { const d0 = sumarDias(hoy, -dias + 1); const x = rs.filter(a => a.fecha >= d0); return { sesiones: x.length, horas: redondear(x.reduce((s, a) => s + (a.movimiento_s || a.duracion_s || 0), 0) / 3600, 1), km: redondear(x.reduce((s, a) => s + (a.distancia_m || 0), 0) / 1000), tss: redondear([...m].filter(([k]) => k >= d0).reduce((s, [, v]) => s + v, 0)) }; };
      const conRes = (await env.DB.prepare("SELECT id, fecha, nombre, fuente, rodillo, resumen FROM actividades WHERE fecha >= ? AND deporte = 'ciclismo' AND duplicada_de IS NULL").bind(sumarDias(hoy, -89)).all()).results;
      const ext = curvaDe(conRes.filter(a => !a.rodillo)), rod = curvaDe(conRes.filter(a => a.rodillo));
      const peso = await env.DB.prepare('SELECT fecha, peso_kg FROM salud WHERE peso_kg IS NOT NULL ORDER BY fecha DESC LIMIT 1').first();
      const fTacx = await ajuste(env, 'factor_tacx', null), sync = await ajuste(env, 'garmin_ultima_sync', null);
      return {
        hoy, ftp_ajustado_w: ftpEn(cx.hist, hoy), historial_ftp: cx.hist,
        ftp_estimado_90_dias: { exterior: estimarFtp(ext), rodillo: estimarFtp(rod) },
        peso: peso ? { kg: peso.peso_kg, fecha: peso.fecha, fuente: 'garmin' } : { kg: await ajuste(env, 'peso_kg', null), fuente: 'ajuste' },
        forma_hoy: { ctl: f.ctl, atl: f.atl, tsb: f.tsb },
        ultimos_7_dias: suma(7), ultimos_28_dias: suma(28),
        factor_tacx_sobre_favero: fTacx ? { valor: fTacx.valor, calibraciones: fTacx.muestras } : 'sin calibrar (falta una salida de rodillo con los Favero conectados)',
        fc_umbral: cx.fcUmbral,
        garmin: sync ? { ultima_sincronizacion: new Date(sync.t).toISOString(), nuevas: sync.nuevas, errores: sync.errores } : 'sin sincronizar todavía'
      };
    }
  },
  {
    name: 'listar_actividades', title: 'Listar actividades',
    description: 'Actividades entre dos fechas (por defecto, los últimos 30 días), de la más reciente a la más antigua, con duración, distancia, potencia, pulso y carga.',
    inputSchema: S({ desde: fechaP('Desde'), hasta: fechaP('Hasta'), deporte: { type: 'string', enum: ['ciclismo', 'natacion', 'carrera', 'fuerza', 'caminar', 'otro'] }, solo: { type: 'string', enum: ['exterior', 'rodillo'] }, limite: { type: 'integer', minimum: 1, maximum: 300 } }), lectura: true,
    async run(env, p) {
      const hoy = hoyLocal(env.ZONA), hasta = esFecha(p.hasta) ? p.hasta : hoy, desde = esFecha(p.desde) ? p.desde : sumarDias(hasta, -29);
      let q = `SELECT ${COLS_LISTA} FROM actividades WHERE fecha BETWEEN ? AND ?`, args = [desde, hasta];
      if (p.deporte) { q += ' AND deporte = ?'; args.push(p.deporte); }
      if (p.solo) q += p.solo === 'rodillo' ? ' AND rodillo = 1' : ' AND rodillo = 0';
      q += ' ORDER BY inicio_utc DESC LIMIT ?'; args.push(p.limite || 100);
      const cx = await contexto(env), rs = (await env.DB.prepare(q).bind(...args).all()).results;
      return { desde, hasta, total: rs.length, actividades: rs.map(a => fila(a, cx)) };
    }
  },
  {
    name: 'actividad', title: 'Detalle de una actividad',
    description: 'Todo lo guardado de una actividad: resumen, mejores potencias, bloques del entrenamiento (objetivo, rodillo, Favero, pulso), comparación Tacx/Favero, zonas y datos de Garmin.',
    inputSchema: S({ id: { type: 'string', description: 'id de listar_actividades, p. ej. garmin:123 o rueda:r1702…' } }, ['id']), lectura: true,
    async run(env, p) {
      const a = await env.DB.prepare('SELECT * FROM actividades WHERE id = ?').bind(p.id).first();
      if (!a) throw new Error('No existe esa actividad');
      const cx = await contexto(env), serie = await env.DB.prepare('SELECT LENGTH(datos) AS b FROM series WHERE id = ?').bind(p.id).first();
      let resumen = {}, bruto; try { resumen = JSON.parse(a.resumen || '{}'); } catch (e) { /* nada */ }
      try { bruto = a.bruto ? JSON.parse(a.bruto) : undefined; } catch (e) { /* nada */ }
      return { ...fila(a, cx), resumen, garmin: bruto, tiene_serie: !!serie };
    }
  },
  {
    name: 'serie', title: 'Serie segundo a segundo',
    description: 'Datos segundo a segundo de una salida de rodillo (potencia del rodillo y de los Favero, objetivo, pulso, cadencia), reducidos a N muestras. Úsala para ver cómo se hizo cada bloque.',
    inputSchema: S({ id: { type: 'string' }, muestras: { type: 'integer', minimum: 20, maximum: 2000, description: 'por defecto 300' }, desde_s: { type: 'integer', minimum: 0 }, hasta_s: { type: 'integer', minimum: 1 } }, ['id']), lectura: true,
    async run(env, p) {
      const r = await env.DB.prepare('SELECT datos FROM series WHERE id = ?').bind(p.id).first();
      if (!r) throw new Error('Esa actividad no tiene serie guardada (las de Garmin solo traen el resumen)');
      const S0 = JSON.parse(await gunzip(r.datos));
      const n = (S0.p || []).length, a = Math.max(0, p.desde_s || 0), b = Math.min(n, p.hasta_s || n);
      const k = Math.max(1, Math.ceil((b - a) / (p.muestras || 300))), campos = ['t', 'p', 'pp', 'tg', 'hr', 'c', 'k'].filter(c => Array.isArray(S0[c]));
      const out = Object.fromEntries(campos.map(c => [c, []]));
      for (let i = a; i < b; i += k) {
        const j = Math.min(b, i + k);
        for (const c of campos) {
          if (c === 't' || c === 'k') { out[c].push(S0[c][i]); continue; }
          let s = 0, m = 0; for (let x = i; x < j; x++) { const v = S0[c][x]; if (v > 0 || c === 'p') { s += v || 0; m++; } }
          out[c].push(m ? Math.round(s / m) : 0);
        }
      }
      return { id: p.id, segundos_totales: n, cada_muestra_s: k, leyenda: { t: 'segundo', p: 'vatios rodillo', pp: 'vatios Favero', tg: 'objetivo', hr: 'pulso', c: 'cadencia', k: 'bloque' }, ...out };
    }
  },
  {
    name: 'curva_potencia', title: 'Curva de potencia',
    description: 'Mejor potencia media para 5 s … 2 h en los últimos N días, separando exterior (Favero) y rodillo, con la fecha de cada marca y el FTP estimado (potencia crítica y 95 % de 20′).',
    inputSchema: S({ dias: { type: 'integer', minimum: 7, maximum: 3650, description: 'por defecto 90' } }), lectura: true,
    async run(env, p) {
      const dias = p.dias || 90, desde = sumarDias(hoyLocal(env.ZONA), -dias + 1);
      const rs = (await env.DB.prepare("SELECT id, fecha, nombre, rodillo, resumen FROM actividades WHERE fecha >= ? AND deporte = 'ciclismo' AND duplicada_de IS NULL").bind(desde).all()).results;
      const ext = curvaDe(rs.filter(a => !a.rodillo)), rod = curvaDe(rs.filter(a => a.rodillo)), rodT = curvaDe(rs.filter(a => a.rodillo), 'mejores_rodillo');
      const fmt = c => Object.fromEntries(DURS.filter(d => c[d]).map(d => [d < 60 ? d + 's' : d / 60 + 'min', c[d]]));
      return { dias, desde, exterior: { curva: fmt(ext), ftp: estimarFtp(ext) }, rodillo_con_favero: { curva: fmt(rod), ftp: estimarFtp(rod) }, rodillo_vatios_tacx: { curva: fmt(rodT), ftp: estimarFtp(rodT) } };
    }
  },
  {
    name: 'forma', title: 'Forma y fatiga',
    description: 'Evolución diaria de carga (TSS), forma física (CTL), fatiga (ATL) y frescura (TSB) en los últimos N días.',
    inputSchema: S({ dias: { type: 'integer', minimum: 7, maximum: 730, description: 'por defecto 60' }, hasta: fechaP('Último día') }), lectura: true,
    async run(env, p) {
      const hasta = esFecha(p.hasta) ? p.hasta : hoyLocal(env.ZONA), desde = sumarDias(hasta, -(p.dias || 60) + 1);
      const cx = await contexto(env), ini = await primeraFecha(env), { m } = await tssPorDia(env, cx, ini);
      const serie = pmc(m, ini < desde ? ini : desde, hasta).filter(x => x.fecha >= desde);
      return { desde, hasta, nota: 'TSB = forma al empezar el día', dias: serie };
    }
  },
  {
    name: 'resumen_semanal', title: 'Resumen por semanas',
    description: 'Totales por semana (lunes a domingo): sesiones, horas, km, desnivel y carga, por deporte y separando rodillo.',
    inputSchema: S({ semanas: { type: 'integer', minimum: 1, maximum: 104, description: 'por defecto 8' } }), lectura: true,
    async run(env, p) {
      const hoy = hoyLocal(env.ZONA), dow = (new Date(hoy + 'T12:00:00Z').getUTCDay() + 6) % 7, lunes = sumarDias(hoy, -dow), desde = sumarDias(lunes, -7 * ((p.semanas || 8) - 1));
      const cx = await contexto(env), rs = (await env.DB.prepare(`SELECT ${COLS_LISTA} FROM actividades WHERE fecha >= ? AND duplicada_de IS NULL`).bind(desde).all()).results;
      const sem = new Map();
      for (let l = desde; l <= lunes; l = sumarDias(l, 7)) sem.set(l, { semana: l, sesiones: 0, horas: 0, km: 0, desnivel_m: 0, tss: 0, por_deporte: {}, horas_rodillo: 0 });
      for (const a of rs) {
        const d = (new Date(a.fecha + 'T12:00:00Z').getUTCDay() + 6) % 7, w = sem.get(sumarDias(a.fecha, -d)); if (!w) continue;
        const h = (a.movimiento_s || a.duracion_s || 0) / 3600, t = tssDe(a, ftpEn(cx.hist, a.fecha), cx.factor, cx.fcUmbral).tss || 0;
        w.sesiones++; w.horas += h; w.km += (a.distancia_m || 0) / 1000; w.desnivel_m += a.desnivel_m || 0; w.tss += t; if (a.rodillo) w.horas_rodillo += h;
        const pd = w.por_deporte[a.deporte] = w.por_deporte[a.deporte] || { sesiones: 0, horas: 0 }; pd.sesiones++; pd.horas += h;
      }
      return { semanas: [...sem.values()].map(w => ({ ...w, horas: redondear(w.horas, 1), km: redondear(w.km), desnivel_m: redondear(w.desnivel_m), tss: redondear(w.tss), horas_rodillo: redondear(w.horas_rodillo, 1), por_deporte: Object.fromEntries(Object.entries(w.por_deporte).map(([k, v]) => [k, { sesiones: v.sesiones, horas: redondear(v.horas, 1) }])) })) };
    }
  },
  {
    name: 'salud', title: 'Salud diaria',
    description: 'Por día (Garmin): sueño (horas y puntuación), variabilidad del pulso nocturna, pulso en reposo, peso, pasos y estrés. Por defecto los últimos 14 días.',
    inputSchema: S({ desde: fechaP('Desde'), hasta: fechaP('Hasta'), con_detalle: { type: 'boolean', description: 'incluye el JSON de Garmin de cada día' } }), lectura: true,
    async run(env, p) {
      const hasta = esFecha(p.hasta) ? p.hasta : hoyLocal(env.ZONA), desde = esFecha(p.desde) ? p.desde : sumarDias(hasta, -13);
      const rs = (await env.DB.prepare(`SELECT fecha, sueno_s, sueno_puntos, vfc, fc_reposo, peso_kg, pasos, estres${p.con_detalle ? ', datos' : ''} FROM salud WHERE fecha BETWEEN ? AND ? ORDER BY fecha`).bind(desde, hasta).all()).results;
      return { desde, hasta, dias: rs.map(r => ({ fecha: r.fecha, sueno_h: r.sueno_s ? redondear(r.sueno_s / 3600, 1) : null, sueno_puntos: r.sueno_puntos, vfc_ms: r.vfc, fc_reposo: r.fc_reposo, peso_kg: r.peso_kg, pasos: r.pasos, estres: r.estres, detalle: r.datos ? JSON.parse(r.datos) : undefined })) };
    }
  },
  {
    name: 'sincronizar_garmin', title: 'Sincronizar Garmin ahora',
    description: 'Trae ya de Garmin las actividades y la salud (por defecto desde la última vez). Máximo 31 días por llamada.',
    inputSchema: S({ desde: fechaP('Desde'), hasta: fechaP('Hasta') }), lectura: false,
    async run(env, p) {
      let { desde, hasta } = p;
      if (esFecha(desde)) { hasta = esFecha(hasta) ? hasta : hoyLocal(env.ZONA); if (sumarDias(desde, 30) < hasta) hasta = sumarDias(desde, 30); }
      else { desde = undefined; hasta = undefined; }
      return await sincronizarGarmin(env, { desde, hasta });
    }
  },
  {
    name: 'fijar_ajustes', title: 'Cambiar FTP, pulso umbral o peso',
    description: 'Guarda un FTP nuevo (vale desde la fecha indicada, por defecto hoy; los días anteriores conservan el suyo), el pulso umbral (para la carga de sesiones sin potencia) o el peso de referencia.',
    inputSchema: S({ ftp_w: { type: 'integer', minimum: 80, maximum: 600 }, ftp_desde: fechaP('Desde cuándo vale el FTP'), fc_umbral: { type: 'integer', minimum: 100, maximum: 220 }, peso_kg: { type: 'number', minimum: 30, maximum: 150 } }), lectura: false,
    async run(env, p) {
      const hecho = {};
      if (p.ftp_w) {
        const desde = esFecha(p.ftp_desde) ? p.ftp_desde : hoyLocal(env.ZONA);
        const h = (await historialFtp(env)).filter(x => x.desde !== desde).concat([{ desde, w: p.ftp_w }]).sort((a, b) => a.desde.localeCompare(b.desde));
        await fijarAjuste(env, 'ftp_historial', h); hecho.historial_ftp = h;
      }
      if (p.fc_umbral) { await fijarAjuste(env, 'fc_umbral', p.fc_umbral); hecho.fc_umbral = p.fc_umbral; }
      if (p.peso_kg) { await fijarAjuste(env, 'peso_kg', p.peso_kg); hecho.peso_kg = p.peso_kg; }
      return { ok: true, ...hecho };
    }
  },
  {
    name: 'leer_notas', title: 'Leer notas del entrenador',
    description: 'Notas guardadas entre conversaciones: plan de la semana, decisiones, objetivos, observaciones. Léelas antes de proponer entrenamientos.',
    inputSchema: S({ tema: { type: 'string' }, limite: { type: 'integer', minimum: 1, maximum: 200 } }), lectura: true,
    async run(env, p) {
      let q = 'SELECT id, creada, tema, texto FROM notas', args = [];
      if (p.tema) { q += ' WHERE tema = ?'; args.push(p.tema); }
      q += ' ORDER BY id DESC LIMIT ?'; args.push(p.limite || 30);
      const rs = (await env.DB.prepare(q).bind(...args).all()).results;
      return { notas: rs.map(r => ({ id: r.id, fecha: new Date(r.creada).toISOString().slice(0, 10), tema: r.tema, texto: r.texto })) };
    }
  },
  {
    name: 'guardar_nota', title: 'Guardar nota del entrenador',
    description: 'Guarda una nota para próximas conversaciones (plan, decisión, objetivo, observación). Úsala solo cuando Fernando esté de acuerdo con lo que se guarda.',
    inputSchema: S({ tema: { type: 'string', description: 'p. ej. plan, objetivo, decision, observacion, dieta' }, texto: { type: 'string', maxLength: 8000 } }, ['texto']), lectura: false,
    async run(env, p) {
      const r = await env.DB.prepare('INSERT INTO notas (creada, tema, texto) VALUES (?, ?, ?)').bind(Date.now(), p.tema || null, String(p.texto).slice(0, 8000)).run();
      return { ok: true, id: r.meta && r.meta.last_row_id };
    }
  },
  {
    name: 'borrar_nota', title: 'Borrar nota del entrenador',
    description: 'Borra una nota por su id (por ejemplo, un plan que ya no vale). Solo si Fernando lo pide.',
    inputSchema: S({ id: { type: 'integer' } }, ['id']), lectura: false, destructiva: true,
    async run(env, p) { await env.DB.prepare('DELETE FROM notas WHERE id = ?').bind(p.id).run(); return { ok: true }; }
  }
];

/* ---------- Protocolo ---------- */
const err = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

async function atender(msg, env) {
  const { id, method, params = {} } = msg || {};
  if (id === undefined || id === null) return null; // notificación
  switch (method) {
    case 'initialize': {
      const v = VERSIONES.includes(params.protocolVersion) ? params.protocolVersion : VERSIONES[0];
      return { jsonrpc: '2.0', id, result: { protocolVersion: v, capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'rueda-datos', title: 'Mis datos de entrenamiento', version: '1.0.0' }, instructions: INSTRUCCIONES } };
    }
    case 'ping': return { jsonrpc: '2.0', id, result: {} };
    case 'tools/list':
      return { jsonrpc: '2.0', id, result: { tools: HERRAMIENTAS.map(h => ({ name: h.name, title: h.title, description: h.description, inputSchema: h.inputSchema, annotations: { title: h.title, readOnlyHint: !!h.lectura, destructiveHint: !!h.destructiva, idempotentHint: !!h.lectura, openWorldHint: false } })) } };
    case 'resources/list': return { jsonrpc: '2.0', id, result: { resources: [] } };
    case 'prompts/list': return { jsonrpc: '2.0', id, result: { prompts: [] } };
    case 'tools/call': {
      const h = HERRAMIENTAS.find(x => x.name === params.name);
      if (!h) return err(id, -32602, 'Herramienta desconocida: ' + params.name);
      try {
        const out = await h.run(env, params.arguments || {});
        return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(out) }] } };
      } catch (e) {
        return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: 'Error: ' + e.message }], isError: true } };
      }
    }
    default: return err(id, -32601, 'Método no disponible: ' + method);
  }
}

export async function manejarMcp(req, env) {
  if (req.method === 'GET' || req.method === 'DELETE') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  if (req.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  let body; try { body = await req.json(); } catch (e) { return json(err(null, -32700, 'JSON no válido'), 400); }
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map(m => atender(m, env)))).filter(Boolean);
    return out.length ? json(out) : new Response(null, { status: 202 });
  }
  const out = await atender(body, env);
  return out ? json(out) : new Response(null, { status: 202 });
}
