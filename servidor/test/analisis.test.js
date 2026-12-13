import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pmc, estimarFtp, ftpEn, tssDe } from '../src/analisis.js';
import { local, sumarDias } from '../src/util.js';

test('FTP vigente por fecha', () => {
  const h = [{ desde: '2000-01-01', w: 208 }, { desde: '2027-01-10', w: 215 }];
  assert.equal(ftpEn(h, '2026-12-13'), 208);
  assert.equal(ftpEn(h, '2027-01-10'), 215);
});
test('TSS de una hora a FTP = 100', () => {
  assert.equal(Math.round(tssDe({ pot_np: 208, movimiento_s: 3600 }, 208, 1, null).tss), 100);
});
test('Rodillo sin pedales se corrige con el factor', () => {
  const t = tssDe({ fuente: 'rueda', potencia_de: 'tacx', pot_np: 218.4, movimiento_s: 3600 }, 208, 1.05, null);
  assert.equal(Math.round(t.tss), 100);
});
test('Forma: TSB es la del inicio del día', () => {
  const m = new Map([['2026-12-01', 100]]);
  const s = pmc(m, '2026-12-01', '2026-12-02');
  assert.equal(s[0].tsb, 0);
  assert.ok(Math.abs(s[1].tsb - (s[0].ctl - s[0].atl)) <= 0.15);
});
test('FTP estimado con potencia crítica', () => {
  const curva = { 180: { w: 287 }, 300: { w: 251 }, 600: { w: 224 }, 1200: { w: 219 } };
  const r = estimarFtp(curva);
  assert.ok(r.cp > 195 && r.cp < 220, 'cp ' + r.cp);
  assert.equal(r.ftp_95_20min, 208);
});
test('Fechas en hora de Madrid', () => {
  assert.equal(local(Date.UTC(2026, 11, 12, 23, 30), 'Europe/Madrid').fecha, '2026-12-13');
  assert.equal(sumarDias('2026-12-31', 1), '2027-01-01');
});
