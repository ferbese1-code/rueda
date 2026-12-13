/* Cálculos de entrenamiento: FTP vigente, carga (TSS), forma (CTL/ATL/TSB), curva de potencia y FTP estimado */
import { ajuste, sumarDias, redondear } from './util.js';

// Duraciones (s) de la curva de potencia
export const DURS = [5, 15, 30, 60, 120, 180, 300, 480, 600, 900, 1200, 1800, 2700, 3600, 5400, 7200];

/* Historial de FTP: [{ desde: 'AAAA-MM-DD', w }] ordenado. El de cada salida es el vigente ese día. */
export async function historialFtp(env) {
  const h = await ajuste(env, 'ftp_historial', null);
  if (Array.isArray(h) && h.length) return h.slice().sort((a, b) => a.desde.localeCompare(b.desde));
  return [{ desde: '2000-01-01', w: 208 }];
}
export function ftpEn(hist, fecha) {
  let w = hist[0].w;
  for (const x of hist) if (x.desde <= fecha) w = x.w;
  return w;
}

/* Factor del rodillo: cuánto marca el Tacx respecto a los Favero (1,05 = un 5 % más) */
export async function factorTacx(env) {
  const f = await ajuste(env, 'factor_tacx', null);
  return f && f.valor ? f.valor : 1;
}

/* Potencia equivalente a los Favero de una salida (en el rodillo se corrige con el factor si no llevaba pedales) */
export function npEquivalente(a, factor) {
  if (!a.pot_np) return null;
  if (a.fuente === 'rueda' && a.potencia_de === 'tacx' && factor) return a.pot_np / factor;
  return a.pot_np;
}

/* TSS de una salida: con potencia si la hay; si no, una estimación por pulso o por duración */
export function tssDe(a, ftp, factor, fcUmbral) {
  const dur = a.movimiento_s || a.duracion_s || 0;
  const np = npEquivalente(a, factor);
  if (np && ftp && dur) { const ifac = np / ftp; return { tss: (dur * np * ifac) / (ftp * 3600) * 100, base: 'potencia', if: ifac }; }
  if (a.fc_media && fcUmbral && dur) { const ifac = Math.min(1.1, a.fc_media / fcUmbral); return { tss: (dur / 3600) * ifac * ifac * 100, base: 'pulso', if: ifac }; }
  return { tss: null, base: null, if: null };
}

/* Forma: CTL (42 días), ATL (7 días) y TSB (forma al empezar el día = CTL − ATL del día anterior) */
export function pmc(tssPorDia, desde, hasta, previo = { ctl: 0, atl: 0 }) {
  const out = []; let ctl = previo.ctl, atl = previo.atl;
  const kc = 1 - Math.exp(-1 / 42), ka = 1 - Math.exp(-1 / 7);
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) {
    const tss = tssPorDia.get(f) || 0, tsb = ctl - atl;
    ctl += (tss - ctl) * kc; atl += (tss - atl) * ka;
    out.push({ fecha: f, tss: redondear(tss), ctl: redondear(ctl, 1), atl: redondear(atl, 1), tsb: redondear(tsb, 1) });
  }
  return out;
}

/* FTP estimado con el modelo de potencia crítica (regresión trabajo–tiempo entre 3 y 20 minutos) y con el 95 % de 20′ */
export function estimarFtp(curva) {
  const pts = DURS.filter(d => d >= 180 && d <= 1200 && curva[d] && curva[d].w).map(d => [d, curva[d].w * d]);
  const res = { cp: null, w_prima_kj: null, ftp_95_20min: curva[1200] && curva[1200].w ? redondear(curva[1200].w * 0.95) : null, puntos: pts.length };
  if (pts.length >= 2) {
    const n = pts.length, sx = pts.reduce((a, p) => a + p[0], 0), sy = pts.reduce((a, p) => a + p[1], 0);
    const sxx = pts.reduce((a, p) => a + p[0] * p[0], 0), sxy = pts.reduce((a, p) => a + p[0] * p[1], 0);
    const den = n * sxx - sx * sx;
    if (den) { const cp = (n * sxy - sx * sy) / den, wp = (sy - cp * sx) / n; res.cp = redondear(cp); res.w_prima_kj = redondear(wp / 1000, 1); }
  }
  return res;
}

/* Curva de potencia: la mejor media de cada duración entre varias salidas (cada una trae sus "mejores") */
export function curvaDe(actividades, clave = 'mejores') {
  const curva = {};
  for (const a of actividades) {
    let r = a._resumen; if (r === undefined) { try { r = a._resumen = JSON.parse(a.resumen || '{}'); } catch (e) { r = a._resumen = {}; } }
    const m = r && r[clave]; if (!m) continue;
    for (const d of DURS) {
      const w = m[d]; if (!w) continue;
      if (!curva[d] || w > curva[d].w) curva[d] = { w: Math.round(w), fecha: a.fecha, id: a.id, nombre: a.nombre };
    }
  }
  return curva;
}
