'use strict';
/* Plan del entrenador: una carpeta por semana (S1, S2…), de lunes a domingo, con sesiones de 60′ como máximo.
   Cada día lleva sus entrenamientos: con pasos propios (en % del FTP; abs: true = vatios fijos)
   o con ref al id de un entrenamiento incorporado (R.BUILTIN_WORKOUTS). «tip» es la nota del entrenador para ese día.
   Los días sin entrenamiento llevan note (título) y text (detalle).
   Para añadir una semana: copiar el bloque de la última y cambiar n, name, from, to, fechas y sesiones. */
window.R = window.R || {};
(function () {
  const ss = (dur, p) => ({ dur, p1: p, p2: p });
  const ramp = (dur, a, b) => ({ dur, p1: a, p2: b });
  const rep = (n, block) => ({ rep: n, block });

  // Over-under de 9′: 3 × (2′ al 93 % + 1′ al 110 %)
  const ou = [ss(120, 0.93), ss(60, 1.10), ss(120, 0.93), ss(60, 1.10), ss(120, 0.93), ss(60, 1.10)];
  const z2_50 = [ramp(300, 0.45, 0.65), ss(2400, 0.68), ramp(300, 0.60, 0.40)];

  R.COACH = {
    id: 'coach', label: 'Entrenador', name: 'Plan del entrenador',
    weeks: [
      {
        n: 1, name: '14–20 dic', from: '2026-12-14', to: '2026-12-20',
        days: [
          { day: 'Lunes 14', date: '2026-12-14', workouts: [
            { id: 'e1-lun', ref: 'cal-tacx-favero', tip: 'Antes, en Ajustes: FTP 228 y tu peso. Con los dos pedales y el pulsómetro. En ayunas, con agua.' }] },
          { day: 'Martes 15', date: '2026-12-15', workouts: [
            { id: 'e1-mar', ref: 'test-20', tip: 'Antes: plátano y café. Los 20′, con los vatios de los PEDALES (no los del rodillo): 0–5′ a 200 W · 5–15′ a 205 W · 15–18′ a 210–215 W · últimos 2′, todo lo que quede. Si a los 5′ vas ahogado, baja 5–10 W. Al terminar, la app te propone el FTP.' }] },
          { day: 'Miércoles 16', date: '2026-12-16', note: 'Descanso', text: 'Hoy no has podido entrar: el fondo Z2 pasa al viernes.', workouts: [] },
          { day: 'Jueves 17', date: '2026-12-17', workouts: [
            { id: 'e1-jue', name: 'Sweet spot 2 × 15′ + 4 × 30″', steps: [ramp(480, 0.45, 0.70), ss(900, 0.90), ss(240, 0.55), ss(900, 0.90), ss(180, 0.55), rep(4, [ss(30, 1.20), ss(90, 0.55)]), ramp(240, 0.55, 0.40)],
              tip: 'Con el FTP nuevo (202), los bloques salen a ~182 W y los 30″ a ~242 W. Con el piñón del test (19–20 km/h), rodillo y pedales van clavados. Sin tomar nada: la cena de ayer ya lleva hidratos. Después, desayuno con proteína.' }] },
          { day: 'Viernes 18', date: '2026-12-18', workouts: [
            { id: 'e1-vie', name: 'VO2max 5 × 3′', steps: [ramp(480, 0.45, 0.70), ss(120, 0.70), rep(2, [ss(30, 1.10), ss(60, 0.50)]), ss(120, 0.55), rep(5, [ss(180, 1.18), ss(180, 0.50)]), ramp(300, 0.55, 0.40)],
              tip: 'Lo más duro de la semana; luego, dos días de descanso. Antes: plátano y café. 5 × 3′ a ~238 W con 3′ muy suaves (~101 W) entre medias, cadencia alta (95–100) y el piñón de siempre (19–21 km/h). Las dos primeras, controladas; la 4ª y la 5ª, duras de verdad. Si una no sale, córtala y pasa a la recuperación: mejor 4 buenas que 5 a medias.' }] },
          { day: 'Sábado 19', date: '2026-12-19', note: 'Descanso', text: 'Sin bici.', workouts: [] },
          { day: 'Domingo 20', date: '2026-12-20', note: 'Descanso', text: 'Sin bici. El lunes empieza la S2.', workouts: [] }
        ]
      },
      {
        n: 2, name: '21–27 dic', from: '2026-12-21', to: '2026-12-27',
        days: [
          { day: 'Lunes 21', date: '2026-12-21', note: 'Sin entrenar', text: '', workouts: [] },
          { day: 'Martes 22', date: '2026-12-22', note: 'Sin entrenar', text: '', workouts: [] },
          { day: 'Miércoles 23', date: '2026-12-23', note: 'Sin entrenar', text: '', workouts: [] },
          { day: 'Jueves 24', date: '2026-12-24', workouts: [
            { id: 'e2-jue', name: 'Over-unders 3 × 9′', steps: [ramp(480, 0.45, 0.70), rep(2, [ss(30, 1.10), ss(60, 0.50)]), ss(120, 0.55), ...ou, ss(180, 0.50), ...ou, ss(180, 0.50), ...ou, ramp(360, 0.55, 0.40)],
              tip: 'Vuelta tras una semana parado: calidad, pero sin ir al límite. Tres bloques de 9′ alternando 2′ a ~188 W y 1′ a ~222 W, como los cambios de ritmo de la grupeta; 3′ suaves entre bloques. Antes: plátano y café. Piñón de siempre (19–21 km/h). El tercer bloque tiene que costar; si el primero ya se hace muy duro, córtalo en los bajos y termina.' }] },
          { day: 'Viernes 25', date: '2026-12-25', note: 'Navidad · descanso', text: 'Sin bici.', workouts: [] },
          { day: 'Sábado 26', date: '2026-12-26', workouts: [
            { id: 'e2-sab', name: 'VO2max 5 × 3′', steps: [ramp(480, 0.45, 0.70), ss(120, 0.70), rep(2, [ss(30, 1.10), ss(60, 0.50)]), ss(120, 0.55), rep(5, [ss(180, 1.18), ss(180, 0.50)]), ramp(300, 0.55, 0.40)],
              tip: 'Solo si puedes entrar. Es la sesión del viernes 18 que no llegaste a hacer: 5 × 3′ a ~238 W con 3′ muy suaves. Antes: plátano y café. Las dos primeras, controladas; si una no sale, córtala: mejor 4 buenas que 5 a medias. Si al final hay grupeta, sal con ella y olvida esta.' }] },
          { day: 'Domingo 27', date: '2026-12-27', workouts: [
            { id: 'e2-dom', name: 'Fondo Z2 · 50′', steps: z2_50, tip: 'Solo si puedes. Suave de verdad (≈ 137 W). Si esta semana solo puedes un día más, mejor el VO2 del sábado.' }] }
        ]
      },
      {
        n: 3, name: '28 dic–3 ene', from: '2026-12-28', to: '2027-01-03',
        days: [
          { day: 'Lunes 28', date: '2026-12-28', note: 'Sin entrenar', text: 'Dolor de cabeza: el VO2 pasa al martes.', workouts: [] },
          { day: 'Martes 29', date: '2026-12-29', workouts: [
            { id: 'e3-mar-vo2', name: 'VO2max 5 × 3′', steps: [ramp(480, 0.45, 0.70), ss(120, 0.70), rep(2, [ss(30, 1.10), ss(60, 0.50)]), ss(120, 0.55), rep(5, [ss(180, 1.18), ss(180, 0.50)]), ramp(300, 0.55, 0.40)],
              tip: 'Hecha: 5 series a 235–237 W, pulso hasta 182. La próxima, igual (238 W) pero a 88–92 rpm, tu cadencia natural.' }] },
          { day: 'Miércoles 30', date: '2026-12-30', workouts: [
            { id: 'e3-mie-um', ref: 'umbral-2x15', tip: 'Sin salida mañana, así que en lugar de la activación toca calidad: 2 × 15′ a ~196 W (97 %), constantes, a 88–92 rpm. Vienes del VO2 de ayer: si en el primer bloque no puedes sostener 196 W, termínalo y haz el resto en Z2.' }] },
          { day: 'Jueves 31', date: '2026-12-31', workouts: [
            { id: 'e3-jue-ss47', name: 'Sweet spot 3 × 10′ · 47′', steps: [ramp(420, 0.45, 0.72), ss(600, 0.90), ss(180, 0.55), ss(600, 0.90), ss(180, 0.55), ss(600, 0.90), ramp(240, 0.55, 0.40)],
              tip: 'Versión de 47′: 3 × 10′ a ~182 W (90 %) con 3′ suaves, a 88–92 rpm. Último día antes de unos días sin bici. Esta noche, Nochevieja: disfruta.' }] },
          { day: 'Viernes 1', date: '2027-01-01', workouts: [
            { id: 'e3-vie-tempo', name: 'Tempo 2 × 18′ · 52′', steps: [ramp(420, 0.45, 0.72), ss(1080, 0.82), ss(240, 0.55), ss(1080, 0.82), ramp(300, 0.55, 0.40)],
              tip: 'Cuarto día del bloque; luego, seis días sin bici para asimilarlo. 2 × 18′ a ~166 W (82 %), constantes, a 88–92 rpm: carga aeróbica que se tolera bien con cansancio. Regla por datos: si en el primer bloque el pulso pasa de 160 de forma sostenida a 166 W, termina la sesión en Z2.' }] },
          { day: 'Sábado 2', date: '2027-01-02', note: 'Descanso', text: 'Sin bici.', workouts: [] },
          { day: 'Domingo 3', date: '2027-01-03', note: 'Descanso', text: 'Sin bici. Cuando vuelvas, dime qué días tienes y preparo la S4.', workouts: [] }
        ]
      }
    ]
  };
})();
