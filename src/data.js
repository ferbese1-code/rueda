'use strict';
/* Métricas de la salida, archivo TCX y conexión con Strava */
(function () {
  const R = window.R;

  /* Muestras a 1 Hz guardadas en columnas: t (s desde el inicio), p, c, hr, v (km/h), d (m), alt (m),
     pp (potencia de los pedales Favero, 0 si no hay), tg (vatios objetivo, 0 si libre), k (bloque del entrenamiento, -1 si no hay)
     y ts (velocidad que da el propio rodillo, en km/h: depende del desarrollo y la cadencia; 0 si no la envía).
     Las salidas antiguas no tienen pp, tg ni k; las anteriores al 14 dic 2026, tampoco ts. */
  R.newSamples = () => ({ t: [], p: [], c: [], hr: [], v: [], d: [], alt: [], pp: [], tg: [], k: [], ts: [] });

  R.metrics = (S, ftp) => {
    const n = S.p.length;
    const m = { n, dur: n, dist: n ? S.d[n - 1] : 0, avgP: 0, maxP: 0, np: 0, ifac: 0, tss: 0, avgHr: 0, maxHr: 0, avgCad: 0, kj: 0, gain: 0, best60: 0, best300: 0, best1200: 0 };
    if (!n) return m;
    let sp = 0, sh = 0, nh = 0, sc = 0, nc = 0;
    for (let i = 0; i < n; i++) {
      sp += S.p[i]; m.maxP = Math.max(m.maxP, S.p[i]);
      if (S.hr[i] > 0) { sh += S.hr[i]; nh++; m.maxHr = Math.max(m.maxHr, S.hr[i]); }
      if (S.c[i] > 0) { sc += S.c[i]; nc++; }
      if (i) { const dy = S.alt[i] - S.alt[i - 1]; if (dy > 0) m.gain += dy; }
    }
    m.avgP = sp / n; m.kj = sp / 1000; m.avgHr = nh ? sh / nh : 0; m.avgCad = nc ? sc / nc : 0;
    // Potencia normalizada (media móvil de 30 s)
    if (n >= 30) {
      let roll = 0, acc = 0, cnt = 0;
      for (let i = 0; i < n; i++) { roll += S.p[i]; if (i >= 30) roll -= S.p[i - 30]; if (i >= 29) { acc += Math.pow(roll / 30, 4); cnt++; } }
      m.np = Math.pow(acc / cnt, 0.25);
    } else m.np = m.avgP;
    m.ifac = ftp ? m.np / ftp : 0;
    m.tss = ftp ? (n * m.np * m.ifac) / (ftp * 3600) * 100 : 0;
    const best = w => { if (n < w) return 0; let s = 0, b = 0; for (let i = 0; i < n; i++) { s += S.p[i]; if (i >= w) s -= S.p[i - w]; if (i >= w - 1) b = Math.max(b, s / w); } return b; };
    m.best60 = best(60); m.best300 = best(300); m.best1200 = best(1200);
    // Rodillo frente a pedales: solo los segundos en que los dos marcan potencia
    const PP = S.pp || [];
    let sT = 0, sF = 0, nF = 0;
    for (let i = 0; i < n; i++) if (PP[i] > 30 && S.p[i] > 30) { sT += S.p[i]; sF += PP[i]; nF++; }
    m.pedN = nF; m.pedAvg = nF ? sF / nF : 0; m.pedTrainerAvg = nF ? sT / nF : 0; m.pedDiff = sF ? sT / sF - 1 : 0;
    return m;
  };

  /* Bloques del entrenamiento a partir de la columna k: duración, objetivo y medias de rodillo, pedales y pulso */
  R.rideBlocks = S => {
    const K = S.k || [], n = S.p.length, out = [];
    if (!K.length) return out;
    let cur = null;
    const close = () => {
      if (!cur) return;
      const avg = (arr, pos) => { let s = 0, c = 0; for (let i = cur.i0; i <= cur.i1; i++) { const v = arr ? arr[i] : 0; if (!pos || v > 0) { s += v || 0; c++; } } return c ? s / c : 0; };
      // Diferencia rodillo–pedales del bloque: solo con los segundos en que los dos marcan potencia
      let sT = 0, sF = 0, nF = 0;
      for (let i = cur.i0; i <= cur.i1; i++) if ((S.pp || [])[i] > 30 && S.p[i] > 30) { sT += S.p[i]; sF += S.pp[i]; nF++; }
      out.push({ k: cur.k, i0: cur.i0, i1: cur.i1, dur: cur.i1 - cur.i0 + 1, tg: avg(S.tg, false), p: avg(S.p, false), pp: avg(S.pp, true), hr: avg(S.hr, true), ts: avg(S.ts, true), dif: nF ? (sT - sF) / nF : null });
      cur = null;
    };
    for (let i = 0; i < n; i++) {
      const k = K[i] == null ? -1 : K[i];
      if (!cur || cur.k !== k) { close(); cur = { k, i0: i, i1: i }; } else cur.i1 = i;
    }
    close();
    return out;
  };

  const iso = ms => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
  /* TCX con una vuelta (lap) por bloque del entrenamiento: así Strava guarda la media de cada bloque */
  R.tcx = ride => {
    const S = ride.samples, n = S.p.length;
    const point = i => {
      let tp = `<Trackpoint><Time>${iso(ride.start + S.t[i] * 1000)}</Time><AltitudeMeters>${S.alt[i].toFixed(1)}</AltitudeMeters><DistanceMeters>${S.d[i].toFixed(1)}</DistanceMeters>`;
      if (S.hr[i] > 0) tp += `<HeartRateBpm><Value>${Math.round(S.hr[i])}</Value></HeartRateBpm>`;
      tp += `<Cadence>${Math.min(254, Math.round(S.c[i]))}</Cadence>`;
      tp += `<Extensions><ns3:TPX><ns3:Speed>${(S.v[i] / 3.6).toFixed(2)}</ns3:Speed><ns3:Watts>${Math.round(S.p[i])}</ns3:Watts></ns3:TPX></Extensions></Trackpoint>`;
      return tp;
    };
    // Vueltas: los bloques del entrenamiento (los de menos de 5 s se juntan con el siguiente) o una sola
    let ranges = R.rideBlocks(S).map(b => [b.i0, b.i1]);
    const merged = [];
    for (const r of ranges) {
      if (merged.length && merged[merged.length - 1][1] - merged[merged.length - 1][0] + 1 < 5) merged[merged.length - 1][1] = r[1];
      else merged.push([r[0], r[1]]);
    }
    if (merged.length > 1 && merged[merged.length - 1][1] - merged[merged.length - 1][0] + 1 < 5) { const last = merged.pop(); merged[merged.length - 1][1] = last[1]; }
    ranges = merged.length ? merged : [[0, n - 1]];
    const laps = ranges.map(([a, b]) => {
      let sp = 0, sh = 0, nh = 0, mh = 0, sc = 0, nc = 0;
      for (let i = a; i <= b; i++) { sp += S.p[i]; if (S.hr[i] > 0) { sh += S.hr[i]; nh++; mh = Math.max(mh, S.hr[i]); } if (S.c[i] > 0) { sc += S.c[i]; nc++; } }
      const dist = S.d[b] - (a ? S.d[a - 1] : 0), secs = b - a + 1;
      const hrBlock = nh ? `<AverageHeartRateBpm><Value>${Math.round(sh / nh)}</Value></AverageHeartRateBpm><MaximumHeartRateBpm><Value>${Math.round(mh)}</Value></MaximumHeartRateBpm>` : '';
      const pts = []; for (let i = a; i <= b; i++) pts.push(point(i));
      return `<Lap StartTime="${iso(ride.start + S.t[a] * 1000)}"><TotalTimeSeconds>${secs}</TotalTimeSeconds><DistanceMeters>${Math.max(0, dist).toFixed(1)}</DistanceMeters><Calories>${Math.round(sp / 1000)}</Calories>${hrBlock}<Intensity>Active</Intensity><Cadence>${Math.round(nc ? sc / nc : 0)}</Cadence><TriggerMethod>Manual</TriggerMethod>
<Track>
${pts.join('\n')}
</Track></Lap>`;
    });
    return `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<Activities><Activity Sport="Biking"><Id>${iso(ride.start)}</Id>
${laps.join('\n')}
<Creator xsi:type="Device_t"><Name>Rueda</Name><UnitId>0</UnitId><ProductID>0</ProductID><Version><VersionMajor>1</VersionMajor><VersionMinor>0</VersionMinor></Version></Creator>
</Activity></Activities></TrainingCenterDatabase>`;
  };

  /* Test de 20′: el bloque libre de 10′ o más (el más largo). FTP = 95 % de la media de los pedales (o del rodillo si no hay) */
  R.test20 = ride => {
    const b = R.rideBlocks(ride.samples).filter(x => x.k >= 0 && !(x.tg > 0) && x.dur >= 600).sort((a, c) => c.dur - a.dur)[0];
    if (!b) return null;
    const src = b.pp > 30 ? 'pedales' : 'rodillo', base = src === 'pedales' ? b.pp : b.p;
    return { src, pp: b.pp, p: b.p, dur: b.dur, ftp: Math.round(base * 0.95) };
  };

  /* Descripción para Strava: lo que necesita leer el entrenador (sin abrir la app) */
  R.rideDescription = ride => {
    const S = ride.samples, m = ride.summary || R.metrics(S, ride.ftp), f = R.fmtNum, ftp = ride.ftp || 0;
    const parts = [];
    parts.push(ride.workoutName ? 'Entrenamiento: ' + ride.workoutName : 'Rodaje libre · ruta ' + ride.routeName);
    parts.push(`FTP en la app: ${ftp} W` + (ride.weight ? ` · peso ${f(ride.weight, ride.weight % 1 ? 1 : 0)} kg` : ''));
    parts.push(`Media ${Math.round(m.avgP)} W · NP ${Math.round(m.np)} W · IF ${f(m.ifac, 2)} · TSS ${Math.round(m.tss)}`);
    if (m.avgHr) parts.push(`FC media ${Math.round(m.avgHr)} · máx. ${Math.round(m.maxHr)} ppm`);
    if (m.pedN >= 60) {
      const pct = m.pedDiff * 100, sign = pct >= 0 ? '+' : '−';
      parts.push(`Favero: ${Math.round(m.pedAvg)} W de media; el rodillo, en esos mismos ${R.fmtTime(m.pedN)}, ${Math.round(m.pedTrainerAvg)} W (rodillo ${sign}${f(Math.abs(pct), 1)} %)`);
    }
    // Bloques de trabajo (objetivo ≥ 85 % del FTP): objetivo → rodillo · Favero · pulso
    // Con pedales o en la calibración salen todos los bloques de 1′ o más (para ver la diferencia en cada uno);
    // si no, solo los de trabajo (objetivo ≥ 85 % del FTP)
    const cal = ride.workoutTest === 'cal', anyF = (S.pp || []).some(v => v > 30), test = ride.workoutTest === 'ftp20';
    const all = cal || anyF || test;
    if (test) {
      const t = R.test20(ride);
      if (t) parts.push(`Test ${R.fmtStepDur(t.dur)}: ${t.src === 'pedales' ? `pedales ${Math.round(t.pp)} W · rodillo ${Math.round(t.p)} W` : `rodillo ${Math.round(t.p)} W (sin pedales)`} → FTP ${t.ftp} W`);
    }
    const work = R.rideBlocks(S).filter(b => b.k >= 0 && (all ? (b.dur >= 60 && (b.tg > 0 || test)) || (b.dur >= 15 && ftp && b.tg >= 0.85 * ftp) : b.dur >= 15 && ftp && b.tg >= 0.85 * ftp));
    if (work.length) {
      const hasF = work.some(b => b.pp > 0), hasH = work.some(b => b.hr > 0), hasS = work.some(b => b.ts > 0);
      parts.push(`${all ? 'Bloques' : 'Bloques de trabajo'} (objetivo → rodillo${hasF ? ' · Favero (dif.)' : ''}${hasH ? ' · ppm' : ''}${hasS ? ' · km/h del rodillo' : ''}):`);
      work.slice(0, 30).forEach((b, i) => {
        let s = `${i + 1}. ${R.fmtStepDur(b.dur)} ${b.tg > 0 ? Math.round(b.tg) : 'libre'}→${Math.round(b.p)} W`;
        if (hasF) {
          const d = b.dif == null ? null : Math.round(b.dif);
          s += ` · ${b.pp ? Math.round(b.pp) : '—'}${d != null ? ` (${d >= 0 ? '+' : '−'}${Math.abs(d)} W)` : ''}`;
        }
        if (hasH) s += ` · ${b.hr ? Math.round(b.hr) : '—'}`;
        if (hasS) s += ` · ${b.ts ? R.fmtNum(b.ts, 1) : '—'}`;
        parts.push(s);
      });
      if (work.length > 30) parts.push(`… y ${work.length - 30} bloques más`);
    }
    parts.push('Grabado con Rueda en rodillo');
    return parts.join('\n');
  };

  /* ---------- Mis datos (servidor propio) ---------- */
  // Mejores medias de potencia (mismas duraciones que el servidor)
  const DURS = [5, 15, 30, 60, 120, 180, 300, 480, 600, 900, 1200, 1800, 2700, 3600, 5400, 7200];
  R.meanMax = arr => {
    const n = arr.length, pre = new Float64Array(n + 1), out = {};
    for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + (arr[i] || 0);
    for (const d of DURS) { if (d > n) break; let b = 0; for (let i = d; i <= n; i++) { const v = pre[i] - pre[i - d]; if (v > b) b = v; } out[d] = Math.round(b / d); }
    return out;
  };
  const npDe = arr => {
    const n = arr.length; if (n < 30) return arr.reduce((a, b) => a + b, 0) / (n || 1);
    let roll = 0, acc = 0, cnt = 0;
    for (let i = 0; i < n; i++) { roll += arr[i]; if (i >= 30) roll -= arr[i - 30]; if (i >= 29) { acc += Math.pow(roll / 30, 4); cnt++; } }
    return Math.pow(acc / cnt, 0.25);
  };
  async function gzipB64(texto) {
    if (typeof CompressionStream === 'undefined') throw new Error('Este navegador no puede comprimir; actualiza Bluefy');
    const buf = new Uint8Array(await new Response(new Blob([texto]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  /* Lo que se envía: la salida con sus cálculos hechos y la serie comprimida */
  R.payloadDatos = async ride => {
    const S = ride.samples, m = ride.summary || R.metrics(S, ride.ftp), n = S.p.length, PP = S.pp || [];
    const loc = new Date(ride.start), pad = x => String(x).padStart(2, '0');
    let fav = null;
    const conPed = PP.filter(v => v > 0).length;
    if (conPed >= 60) {
      fav = { n: m.pedN || 0, media: Math.round(m.pedAvg || 0), rodillo: Math.round(m.pedTrainerAvg || 0), dif: m.pedDiff || 0, np: Math.round(npDe(PP)), media_total: Math.round(PP.reduce((a, b) => a + (b || 0), 0) / n) };
    }
    const bloques = R.rideBlocks(S).filter(b => b.k >= 0).map(b => ({ dur: b.dur, tg: Math.round(b.tg), p: Math.round(b.p), pp: Math.round(b.pp), hr: Math.round(b.hr) }));
    const salida = {
      id: ride.id, inicio: ride.start, local: `${loc.getFullYear()}-${pad(loc.getMonth() + 1)}-${pad(loc.getDate())}T${pad(loc.getHours())}:${pad(loc.getMinutes())}`,
      nombre: ride.name, entrenamiento: ride.workoutName || '', ruta: ride.routeName, test: ride.workoutTest || '', ftp_app: ride.ftp, peso: ride.weight,
      duracion: n, distancia: Math.round(m.dist || 0), desnivel: Math.round(m.gain || 0), media: Math.round(m.avgP), np: Math.round(m.np), max: Math.round(m.maxP),
      fc_media: m.avgHr ? Math.round(m.avgHr) : null, fc_max: m.maxHr ? Math.round(m.maxHr) : null, cadencia: Math.round(m.avgCad), kj: Math.round(m.kj),
      mejores: R.meanMax(S.p), mejores_favero: conPed >= n * 0.8 ? R.meanMax(PP) : undefined, favero: fav || undefined,
      bloques: bloques.length ? bloques : undefined, descripcion: R.rideDescription(ride)
    };
    const serie = { t: S.t, p: S.p, pp: PP.length ? PP : undefined, tg: S.tg, hr: S.hr, c: S.c, k: S.k };
    return { v: 1, salida, serie_gz: await gzipB64(JSON.stringify(serie)) };
  };

  const D = R.misDatos = {};
  D.cfg = () => R.store.get('misdatos', { url: '', clave: '', auto: true });
  D.save = c => R.store.set('misdatos', c);
  D.activo = () => { const c = D.cfg(); return !!(c.url && c.clave); };
  const base = () => D.cfg().url.trim().replace(/\/+$/, '').replace(/\/mcp$/, '');
  async function pedir(ruta, opts = {}) {
    const c = D.cfg();
    let res;
    try { res = await fetch(base() + ruta, { ...opts, headers: { ...(opts.headers || {}), Authorization: 'Bearer ' + c.clave } }); }
    catch (e) { throw new Error('No se pudo contactar con tu servidor. Revisa la dirección y la conexión.'); }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || 'Tu servidor respondió ' + res.status);
    return j;
  }
  D.probar = () => pedir('/api/estado');
  D.enviar = async ride => {
    const body = JSON.stringify(await R.payloadDatos(ride));
    const j = await pedir('/api/rueda', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
    return { ok: true, id: j.id, at: Date.now() };
  };

  /* ---------- Strava ---------- */
  const S = R.strava = {};
  const AUTH = 'https://www.strava.com/oauth/authorize', TOKEN = 'https://www.strava.com/oauth/token', API = 'https://www.strava.com/api/v3';
  S.cfg = () => ({ hidden: true, ...R.store.get('strava', { clientId: '', clientSecret: '', autoUpload: true }) });
  S.save = c => R.store.set('strava', c);
  S.connected = () => { const c = S.cfg(); return !!(c.refreshToken && c.clientId); };
  S.redirectUri = () => location.origin + location.pathname;
  S.canRedirect = () => /^https?:$/.test(location.protocol) && window.top === window.self;

  // Para subir hace falta activity:write; para poder ocultar (editar) la actividad, además, verla: activity:read_all
  S.SCOPE = 'read,activity:read_all,activity:write';
  S.puedeOcultar = () => /activity:read/.test(S.cfg().scope || '');
  S.authorize = () => {
    const c = S.cfg();
    if (!c.clientId || !c.clientSecret) throw new Error('Escribe el Client ID y el Client Secret de tu app de Strava');
    const state = Math.random().toString(36).slice(2, 10);
    R.store.set('stravaState', state);
    const q = new URLSearchParams({ client_id: c.clientId, redirect_uri: S.redirectUri(), response_type: 'code', approval_prompt: 'force', scope: S.SCOPE, state });
    location.href = AUTH + '?' + q.toString();
  };

  async function tokenRequest(params) {
    const c = S.cfg();
    let res;
    try {
      res = await fetch(TOKEN, { method: 'POST', body: new URLSearchParams({ client_id: c.clientId, client_secret: c.clientSecret, ...params }) });
    } catch (e) { throw new Error('No se pudo contactar con Strava. Revisa la conexión a internet.'); }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.message === 'Bad Request' ? 'Strava rechazó la petición: revisa Client ID, Client Secret y el dominio de autorización.' : (j.message || 'Error de Strava ' + res.status));
    const nc = { ...S.cfg(), accessToken: j.access_token, refreshToken: j.refresh_token || c.refreshToken, expiresAt: j.expires_at };
    if (j.athlete) nc.athlete = { id: j.athlete.id, name: [j.athlete.firstname, j.athlete.lastname].filter(Boolean).join(' ') };
    S.save(nc); return nc;
  }

  S.exchange = async (code, scope) => {
    const nc = await tokenRequest({ code, grant_type: 'authorization_code' });
    if (scope && !/activity:write/.test(scope)) { nc.noWrite = true; S.save(nc); throw new Error('Has conectado Strava sin permiso para subir actividades. Vuelve a conectar y deja marcada esa casilla.'); }
    delete nc.noWrite; nc.scope = scope || ''; S.save(nc); return nc;
  };

  /* Al volver de Strava: ?code=...&scope=...&state=... */
  S.handleRedirect = async () => {
    const q = new URLSearchParams(location.search);
    if (!q.has('code') && !q.has('error')) return null;
    const clean = () => { try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* nada */ } };
    if (q.get('error')) { clean(); throw new Error('Has cancelado la conexión con Strava'); }
    const code = q.get('code'), scope = q.get('scope') || '';
    clean();
    const c = S.cfg();
    if (!c.clientId || !c.clientSecret) {
      R.store.set('stravaPendingCode', { code, scope, at: Date.now() });
      throw new Error('Strava ha vuelto a un navegador sin tus claves. Copia esta dirección y pégala en Ajustes › Strava desde Bluefy.');
    }
    return S.exchange(code, scope);
  };

  /* Pegar a mano la dirección de vuelta (si se abrió en otro navegador) */
  S.fromPasted = async text => {
    let code = '', scope = '';
    try { const u = new URL(text.trim()); code = u.searchParams.get('code') || ''; scope = u.searchParams.get('scope') || ''; } catch (e) { code = text.trim(); }
    if (!code) throw new Error('No encuentro el código en lo que has pegado');
    return S.exchange(code, scope);
  };

  S.token = async () => {
    const c = S.cfg();
    if (!c.refreshToken) throw new Error('Strava no está conectado');
    if (c.accessToken && c.expiresAt && c.expiresAt - 120 > Date.now() / 1000) return c.accessToken;
    const nc = await tokenRequest({ grant_type: 'refresh_token', refresh_token: c.refreshToken });
    return nc.accessToken;
  };

  S.disconnect = () => { const c = S.cfg(); delete c.accessToken; delete c.refreshToken; delete c.expiresAt; delete c.athlete; S.save(c); };

  /* Sube la salida como VirtualRide y espera a que Strava la procese */
  S.upload = async (ride, onStatus) => {
    const tok = await S.token();
    const fd = new FormData();
    fd.append('file', new Blob([R.tcx(ride)], { type: 'application/vnd.garmin.tcx+xml' }), `rueda-${ride.id}.tcx`);
    fd.append('data_type', 'tcx');
    fd.append('name', ride.name || 'Rodillo');
    fd.append('description', R.rideDescription(ride));
    fd.append('trainer', '1');
    fd.append('sport_type', 'VirtualRide');
    fd.append('external_id', 'rueda-' + ride.id);
    onStatus && onStatus('Enviando a Strava…');
    let res;
    try { res = await fetch(API + '/uploads', { method: 'POST', headers: { Authorization: 'Bearer ' + tok }, body: fd }); }
    catch (e) { throw new Error('No se pudo enviar a Strava. Revisa la conexión a internet.'); }
    let j = await res.json().catch(() => ({}));
    if (res.status === 401) throw new Error('Strava ha rechazado el permiso. Vuelve a conectar Strava en Ajustes.');
    if (!res.ok) throw new Error(j.error || j.message || 'Strava respondió con error ' + res.status);
    const id = j.id_str || j.id;
    for (let i = 0; i < 40 && !j.activity_id && !j.error; i++) {
      onStatus && onStatus('Strava está procesando la actividad…');
      await R.sleep(2500);
      const r2 = await fetch(API + '/uploads/' + id, { headers: { Authorization: 'Bearer ' + tok } });
      j = await r2.json().catch(() => ({}));
    }
    if (j.error) {
      const dup = /duplicate/i.test(j.error); const m = (j.error.match(/activities\/(\d+)/) || [])[1];
      if (dup && m) return { activityId: m, url: 'https://www.strava.com/activities/' + m, duplicate: true };
      throw new Error(dup ? 'Esta salida ya estaba en Strava' : j.error.replace(/<[^>]+>/g, ''));
    }
    if (!j.activity_id) throw new Error('Strava sigue procesando. Mírala en Strava en unos minutos.');
    const out = { activityId: String(j.activity_id), url: 'https://www.strava.com/activities/' + j.activity_id };
    if (S.cfg().hidden) {
      onStatus && onStatus('Ocultando en Strava…');
      const h = await S.hide(out.activityId); out.hidden = h.ok; if (!h.ok) out.hideError = h.error;
    }
    return out;
  };

  /* Oculta la actividad del inicio de tus seguidores y de los clubes ("silenciar" en Strava).
     La API de Strava no deja ponerla en "Solo tú": eso depende de la visibilidad por defecto de tu cuenta.
     Devuelve { ok, error } con el motivo si Strava no lo acepta. */
  S.hide = async activityId => {
    let last = '';
    for (let i = 0; i < 3; i++) {
      if (i) await R.sleep(i * 3000);
      try {
        const tok = await S.token();
        const json = i !== 1; // 1.º y 3.º intento en JSON (lo documentado); el 2.º como formulario
        const res = await fetch(API + '/activities/' + activityId, {
          method: 'PUT',
          headers: json ? { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' } : { Authorization: 'Bearer ' + tok },
          body: json ? JSON.stringify({ hide_from_home: true }) : new URLSearchParams({ hide_from_home: 'true' })
        });
        const j = await res.json().catch(() => ({}));
        if (res.ok && j.hide_from_home !== false) return { ok: true };
        if (res.ok) last = 'aceptó el cambio pero no la ha silenciado';
        else if (res.status === 401 || res.status === 403 || res.status === 404) { last = 'falta el permiso para ver tus actividades: en Ajustes › Strava pulsa «Volver a conectar» y deja marcadas todas las casillas'; break; }
        else last = 'respondió ' + res.status + (j.message ? ' (' + j.message + ')' : '');
      } catch (e) { last = 'no deja hacer este cambio desde el navegador'; }
    }
    return { ok: false, error: last };
  };
})();
