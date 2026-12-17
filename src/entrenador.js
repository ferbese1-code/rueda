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
      }
    ]
  };
})();
