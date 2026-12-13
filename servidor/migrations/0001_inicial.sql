-- Mis datos de entrenamiento (Rueda + Garmin)

CREATE TABLE actividades (
  id TEXT PRIMARY KEY,            -- 'garmin:123456' o 'rueda:r1702…'
  fuente TEXT NOT NULL,           -- garmin | rueda
  inicio_utc INTEGER NOT NULL,    -- milisegundos
  inicio_local TEXT,              -- AAAA-MM-DDTHH:MM:SS (hora de Madrid)
  fecha TEXT NOT NULL,            -- AAAA-MM-DD (día local)
  deporte TEXT NOT NULL,          -- ciclismo | natacion | carrera | fuerza | caminar | otro
  rodillo INTEGER NOT NULL DEFAULT 0,
  nombre TEXT,
  duracion_s REAL,
  movimiento_s REAL,
  distancia_m REAL,
  desnivel_m REAL,
  pot_media REAL,
  pot_np REAL,
  pot_max REAL,
  potencia_de TEXT,               -- favero | tacx | garmin (lo que diga el dispositivo)
  fc_media REAL,
  fc_max REAL,
  cadencia REAL,
  kj REAL,
  calorias REAL,
  duplicada_de TEXT,              -- si es la misma salida que otra (no cuenta dos veces)
  resumen TEXT,                   -- JSON: mejores potencias, bloques, zonas, Favero, descripción
  bruto TEXT,                     -- JSON original (Garmin) recortado
  creada INTEGER NOT NULL,
  actualizada INTEGER NOT NULL
);
CREATE INDEX actividades_inicio ON actividades(inicio_utc);
CREATE INDEX actividades_fecha ON actividades(fecha);

-- Series segundo a segundo (JSON comprimido con gzip)
CREATE TABLE series (
  id TEXT PRIMARY KEY,
  datos BLOB NOT NULL
);

-- Salud diaria (Garmin)
CREATE TABLE salud (
  fecha TEXT PRIMARY KEY,
  sueno_s REAL,
  sueno_puntos REAL,
  vfc REAL,                       -- variabilidad del pulso (media de la noche, ms)
  fc_reposo REAL,
  peso_kg REAL,
  pasos REAL,
  estres REAL,
  datos TEXT,                     -- JSON recortado por tipo
  actualizada INTEGER NOT NULL
);

CREATE TABLE ajustes (
  clave TEXT PRIMARY KEY,
  valor TEXT
);

-- Notas del entrenador (planes, decisiones, observaciones)
CREATE TABLE notas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  creada INTEGER NOT NULL,
  tema TEXT,
  texto TEXT NOT NULL
);

-- Registro de sincronizaciones (sin datos personales)
CREATE TABLE registro (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  t INTEGER NOT NULL,
  tipo TEXT NOT NULL,
  ok INTEGER NOT NULL,
  texto TEXT
);
