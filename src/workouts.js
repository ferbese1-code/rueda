'use strict';
/* Entrenamientos estructurados: incorporados, importación .zwo y motor ERG */
(function () {
  const R = window.R;
  const ss = (dur, p, o = {}) => ({ dur, p1: p, p2: p, ...o });
  const ramp = (dur, a, b) => ({ dur, p1: a, p2: b });
  const ssW = (dur, w) => ({ dur, p1: w, p2: w, abs: true });
  const free = dur => ({ dur, free: true });
  const rep = (n, block) => ({ rep: n, block });

  const rampTest = [ssW(300, 100)];
  for (let w = 120; w <= 600; w += 20) rampTest.push(ssW(60, w));

  R.BUILTIN_WORKOUTS = [
    { id: 'ftp-3x10-4020', name: 'FTP - 3 x (10 x 40/20)', desc: 'Calentamiento 12′ · 3 × (10 × 40″ al 115 % / 20″ al 50 %) con 4′ suaves entre series · vuelta a la calma', steps: [ramp(300, 0.53, 0.73), ss(60, 0.73), ss(60, 0.78), ss(60, 0.83), ss(60, 0.88), ss(180, 0.55), rep(10, [ss(40, 1.15), ss(20, 0.5)]), ss(240, 0.55), rep(10, [ss(40, 1.15), ss(20, 0.5)]), ss(240, 0.55), rep(10, [ss(40, 1.15), ss(20, 0.5)]), ss(300, 0.55), ramp(300, 0.6, 0.4)] },
    { id: 'vo2-90', name: 'VO2max - 90´ - 2 x (12 x 30" /20) + 4 x 3´', desc: 'Calentamiento 15′ · 2 × (12 × 30″ al 125 % / 20″) · 4 × 3′ al 113 % · 15′ en Z2 · vuelta a la calma', steps: [ramp(300, 0.53, 0.73), ss(60, 0.73), ss(60, 0.78), ss(60, 0.83), ss(60, 0.88), ss(360, 0.55), rep(12, [ss(30, 1.25), ss(20, 0.50)]), ss(300, 0.55), rep(12, [ss(30, 1.25), ss(20, 0.50)]), ss(360, 0.55), rep(4, [ss(180, 1.13), ss(180, 0.50)]), ss(900, 0.68), ramp(300, 0.60, 0.40)] },
    { id: 'vo2130', name: 'VO2 · 130 % FTP', desc: 'Tres series progresivas: 20/40, 30/30, 40/20, 50/10 y 60″', steps: [ramp(600, 0.40, 0.65), ss(120, 0.40), rep(3, [ss(20, 1.3), ss(40, 0.3), ss(30, 1.3), ss(30, 0.3), ss(40, 1.3), ss(20, 0.3), ss(50, 1.3), ss(10, 0.3), ss(60, 1.3), ss(300, 0.40)])] },
    { id: 'ss3x12', name: 'Sweet spot · 3 × 12′', desc: 'Tres bloques al 90 % con 4′ de recuperación · 57′', steps: [ramp(480, 0.45, 0.70), ss(720, 0.90), ss(240, 0.55), ss(720, 0.90), ss(240, 0.55), ss(720, 0.90), ramp(300, 0.55, 0.40)] },
    { id: 'umbral-2x15', name: 'Umbral · 2 × 15′', desc: 'Dos bloques de 15′ al 97 % con 5′ suaves entre medias · 51′', steps: [ramp(480, 0.45, 0.70), ss(120, 0.80), ss(60, 0.55), ss(900, 0.97), ss(300, 0.55), ss(900, 0.97), ramp(300, 0.55, 0.40)] },
    { id: 'recuperacion-40', name: 'Recuperación · 40′', desc: 'Muy suave (Z1), para el día después de la grupeta · 40′', steps: [ramp(300, 0.40, 0.52), ss(1800, 0.52), ramp(300, 0.50, 0.40)] },
    { id: 'z2-60', name: 'Fondo Z2 · 60′', desc: 'Una hora continua en zona 2', steps: [ramp(300, 0.45, 0.65), ss(3000, 0.68), ramp(300, 0.60, 0.40)] },
    { id: 'activacion-40', name: 'Activación · 40′', desc: 'La víspera de la grupeta o de una prueba: Z2, 3 × 1′ al 105 % y 3 sprints de 15″. Llegar fresco y con las piernas despiertas', steps: [ramp(480, 0.45, 0.65), ss(720, 0.65), rep(3, [ss(60, 1.05), ss(120, 0.55)]), rep(3, [ss(15, 1.50), ss(105, 0.50)]), ramp(300, 0.55, 0.40)] },
    { id: 'cal-tacx-favero', name: 'Calibración Tacx–Favero · 46′', desc: 'Con los pedales conectados: 5′ a 120, 150, 180 y 210 W fijos y luego 16′ en Z2. Compara lo que marcan rodillo y pedales', test: 'cal', steps: [ramp(300, 0.45, 0.65), ssW(300, 120), ssW(300, 150), ssW(300, 180), ssW(300, 210), ss(960, 0.68), ramp(300, 0.60, 0.40)] },
    { id: 'test-20', name: 'Test FTP · 20′', desc: 'Calentamiento con 3 × 1′, y 20′ a tope y constantes en modo libre (llano). FTP = 95 % de la media de los pedales · 50′', test: 'ftp20', steps: [ramp(600, 0.45, 0.70), rep(3, [ss(60, 1.05), ss(60, 0.55)]), ss(240, 0.55), free(1200), ramp(600, 0.55, 0.40)] },
    { id: 'ramp', name: 'Test de rampa', desc: '+20 W cada minuto hasta no poder. FTP ≈ 75 % del mejor minuto', test: 'ramp', steps: rampTest }
  ];

  function flatten(steps) {
    const out = [];
    const walk = arr => arr.forEach(s => { if (s.rep) { for (let i = 0; i < s.rep; i++) walk(s.block); } else if (s.dur > 0) out.push({ ...s }); });
    walk(steps); let t = 0; out.forEach(s => { s.t0 = t; t += s.dur; });
    return out;
  }
  R.flattenWorkout = w => flatten(w.steps);

  R.workoutStats = (w, ftp) => {
    const st = flatten(w.steps); let dur = 0, tss = 0;
    st.forEach(s => {
      dur += s.dur;
      const f = s.free ? 0.6 : s.abs ? ((s.p1 + s.p2) / 2) / ftp : (s.p1 + s.p2) / 2;
      tss += (s.dur / 3600) * f * f * 100;
    });
    return { dur, tss: Math.round(tss), steps: st.length };
  };

  R.stepWatts = (s, ftp, bias = 1, frac = 0) => {
    if (!s || s.free) return null;
    const v = s.p1 + (s.p2 - s.p1) * frac;
    return Math.round(s.abs ? v : v * ftp * bias);
  };

  class WorkoutRun {
    constructor(def) { this.def = def; this.steps = flatten(def.steps); this.total = this.steps.reduce((a, s) => a + s.dur, 0); this.t = 0; this.idx = 0; this.done = false; this.bias = 1; }
    tick(dt) {
      if (this.done) return false;
      this.t += dt; const prev = this.idx;
      while (this.idx < this.steps.length && this.t >= this.steps[this.idx].t0 + this.steps[this.idx].dur) this.idx++;
      if (this.idx >= this.steps.length) { this.done = true; this.idx = this.steps.length - 1; }
      return this.idx !== prev || this.done;
    }
    skip() { if (this.done) return; const s = this.steps[this.idx]; this.t = s.t0 + s.dur + 0.001; this.tick(0); }
    finish() { this.done = true; }
    cur() { return this.done ? null : this.steps[this.idx]; }
    next() { return this.done ? null : this.steps[this.idx + 1] || null; }
    frac() { const s = this.cur(); return s ? R.clamp((this.t - s.t0) / s.dur, 0, 1) : 0; }
    left() { const s = this.cur(); return s ? s.t0 + s.dur - this.t : 0; }
    target(ftp) { return R.stepWatts(this.cur(), ftp, this.bias, this.frac()); }
  }
  R.WorkoutRun = WorkoutRun;

  /* Importar .zwo (formato de entrenamientos de Zwift) */
  R.parseZwo = (text, fname) => {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('El archivo no es un .zwo válido');
    const pick = tag => { const el = doc.getElementsByTagName(tag)[0]; return el ? el.textContent.trim() : ''; };
    const wk = doc.getElementsByTagName('workout')[0];
    if (!wk) throw new Error('El archivo no contiene un bloque <workout>');
    const steps = [];
    for (const el of Array.from(wk.children)) {
      const num = k => { for (const n of [k, k.toLowerCase()]) { const v = el.getAttribute(n); if (v != null && v !== '') return parseFloat(v); } return null; };
      const tag = el.tagName.toLowerCase(), dur = num('Duration') || 0, cad = num('Cadence');
      const extra = cad ? { cad } : {};
      if (tag === 'warmup' || tag === 'cooldown' || tag === 'ramp') {
        const lo = num('PowerLow'), hi = num('PowerHigh');
        steps.push({ dur, p1: lo != null ? lo : 0.5, p2: hi != null ? hi : 0.5, ...extra });
      } else if (tag === 'steadystate' || tag === 'solidstate') {
        let p = num('Power'); if (p == null) { const lo = num('PowerLow'), hi = num('PowerHigh'); p = lo != null && hi != null ? (lo + hi) / 2 : 0.6; }
        steps.push(ss(dur, p, extra));
      } else if (tag === 'intervalst') {
        const n = num('Repeat') || 1, on = num('OnDuration') || 0, off = num('OffDuration') || 0;
        const pon = num('OnPower') ?? num('PowerOnHigh') ?? num('PowerOnLow') ?? 1;
        const poff = num('OffPower') ?? num('PowerOffLow') ?? num('PowerOffHigh') ?? 0.5;
        const con = num('CadenceOn') || num('Cadence'), coff = num('CadenceResting');
        steps.push(rep(n, [ss(on, pon, con ? { cad: con } : {}), ss(off, poff, coff ? { cad: coff } : {})]));
      } else if (tag === 'freeride' || tag === 'maxeffort') {
        steps.push(free(dur));
      }
    }
    if (!steps.length) throw new Error('No se encontraron bloques de entrenamiento en el archivo');
    return { id: newId(), name: pick('name') || fname.replace(/\.zwo$/i, ''), desc: pick('description').slice(0, 140) || 'Importado de .zwo', steps, custom: true };
  };

  const newId = () => 'w-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  /* Importar .erg (vatios) y .mrc (% FTP): TrainingPeaks, TrainerRoad, Golden Cheetah… */
  R.parseErgMrc = (text, fname) => {
    let inData = false, pct = /\.mrc$/i.test(fname) ? true : /\.erg$/i.test(fname) ? false : null, ftpFile = 0, desc = '', name = '';
    const pts = [];
    for (const raw of text.split(/\r?\n/)) {
      const l = raw.trim(); if (!l) continue;
      const up = l.toUpperCase();
      if (up.startsWith('[COURSE DATA]')) { inData = true; continue; }
      if (up.startsWith('[')) { inData = false; continue; }
      if (!inData) {
        if (/MINUTES\s+PERCENT/i.test(l)) { pct = true; continue; }
        if (/MINUTES\s+WATTS/i.test(l)) { pct = false; continue; }
        const m = l.match(/^([A-Za-z ]+?)\s*=\s*(.*)$/);
        if (m) {
          const k = m[1].trim().toUpperCase(), v = m[2].trim();
          if (k === 'DESCRIPTION') desc = v;
          if (k === 'FILE NAME') name = v.replace(/\.(erg|mrc)$/i, '');
          if (k === 'FTP') ftpFile = parseFloat(v) || 0;
        }
        continue;
      }
      const n = l.split(/[\s,;]+/).map(parseFloat);
      if (n.length >= 2 && isFinite(n[0]) && isFinite(n[1])) pts.push([n[0], n[1]]);
    }
    if (pts.length < 2) throw new Error('El archivo no tiene datos de entrenamiento ([COURSE DATA])');
    if (pct == null) pct = Math.max(...pts.map(p => p[1])) <= 200;
    const steps = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const dur = Math.round((pts[i + 1][0] - pts[i][0]) * 60);
      if (dur <= 0) continue;
      let a = pts[i][1], b = pts[i + 1][1], abs = false;
      if (pct) { a /= 100; b /= 100; }
      else if (ftpFile > 0) { a /= ftpFile; b /= ftpFile; } // se adapta a tu FTP
      else abs = true;
      const prev = steps[steps.length - 1];
      if (prev && prev.p1 === prev.p2 && a === b && prev.p1 === a && !!prev.abs === abs) { prev.dur += dur; continue; }
      steps.push(abs ? { dur, p1: a, p2: b, abs: true } : { dur, p1: a, p2: b });
    }
    if (!steps.length) throw new Error('No se encontraron bloques de entrenamiento en el archivo');
    const ext = (fname.match(/\.(erg|mrc)$/i) || ['', pct ? 'mrc' : 'erg'])[1].toLowerCase();
    return { id: newId(), name: name || desc.slice(0, 60) || fname.replace(/\.(erg|mrc)$/i, ''), desc: (desc && desc !== name ? desc : 'Importado de .' + ext).slice(0, 140), steps, custom: true };
  };

  /* Elige el lector según la extensión o el contenido */
  R.parseWorkoutFile = (text, fname) => {
    const t = text.replace(/^﻿/, '');
    if (/\.fit$/i.test(fname)) throw new Error('Los .fit de entrenamiento no se pueden importar. Expórtalo como .zwo, .erg o .mrc');
    if (/\.zwo$/i.test(fname) || /<workout(_file)?[\s>]/i.test(t)) return R.parseZwo(t, fname);
    if (/\.(erg|mrc)$/i.test(fname) || /\[COURSE (HEADER|DATA)\]/i.test(t)) return R.parseErgMrc(t, fname);
    throw new Error('Formato no reconocido. Usa .zwo, .erg o .mrc');
  };

  /* Planes por semanas: el del entrenador (src/entrenador.js) y el de Fernando de 2024 (src/plan.js) */
  R.PLANS = () => [R.COACH, R.PLAN ? { ...R.PLAN, id: 'mine', label: 'Mi plan 2024' } : null].filter(P => P && P.weeks && P.weeks.length);

  /* Entrenamientos de los planes (plan › semana › día). Un «ref» toma los pasos de un entrenamiento incorporado. */
  R.planWorkouts = () => {
    const out = [];
    R.PLANS().forEach(P => P.weeks.forEach(wk => wk.days.forEach(d => (d.workouts || []).forEach(w => {
      const base = w.ref ? R.BUILTIN_WORKOUTS.find(b => b.id === w.ref) : null;
      if (w.ref && !base) return;
      out.push({ ...(base || {}), ...w, name: w.name || base.name, steps: w.steps || base.steps, plan: true, planId: P.id, week: wk.n, weekName: wk.name, day: d.day, date: d.date || '', desc: `Semana ${wk.n} · ${d.day}` });
    }))));
    return out;
  };
  R.allWorkouts = () => R.planWorkouts().concat(R.BUILTIN_WORKOUTS, R.store.get('customWorkouts', []));
})();
