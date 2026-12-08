/**
 * Esquema de la base. Cada sentencia es idempotente: se corre al conectar.
 * Para cambios futuros, agregar sentencias al final (ALTER TABLE … ADD COLUMN IF NOT EXISTS …).
 */
export const ESQUEMA = [
  `CREATE TABLE IF NOT EXISTS movimientos (
    id            text PRIMARY KEY,
    fuente        text NOT NULL,
    fecha         date NOT NULL,
    periodo       text NOT NULL,
    descripcion   text NOT NULL,
    comercio      text NOT NULL,
    monto         numeric(14,2) NOT NULL,
    moneda        text NOT NULL,
    monto_ars     numeric(14,2),
    tc            numeric(12,4),
    tc_estimado   boolean NOT NULL DEFAULT false,
    cuota_actual  integer,
    cuota_total   integer,
    tipo          text NOT NULL,
    referencia    text,
    archivo       text NOT NULL,
    -- clasificación (solo gastos, reintegros e impuestos)
    destino       text,
    categoria     text,
    -- compartidos: quién pagó y qué parte me toca (0 a 100)
    pagado_por    text NOT NULL DEFAULT 'yo',
    parte_mia     numeric(5,2) NOT NULL DEFAULT 100,
    nota          text,
    importado_en  timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS movimientos_periodo ON movimientos (periodo)`,
  `CREATE TABLE IF NOT EXISTS reglas (
    id            serial PRIMARY KEY,
    patron        text NOT NULL,
    coincidencia  text NOT NULL DEFAULT 'contiene',
    fuente        text,
    destino       text NOT NULL,
    categoria     text,
    origen        text NOT NULL DEFAULT 'inicial',
    creada_en     timestamptz NOT NULL DEFAULT now(),
    UNIQUE NULLS NOT DISTINCT (patron, coincidencia, fuente)
  )`,
  // 2026-12: "Mascota" pasa a llamarse "Gatos"
  `UPDATE movimientos SET categoria = 'Gatos' WHERE categoria = 'Mascota'`,
  `UPDATE reglas SET categoria = 'Gatos' WHERE categoria = 'Mascota'`,
  // 2026-12: dos usuarios. "de" dice de quién es un gasto personal (lo compartido es de los dos)
  `ALTER TABLE movimientos ADD COLUMN IF NOT EXISTS de text NOT NULL DEFAULT 'yo'`,
  // 2026-12: nombre propio para un gasto ("EBANX S.A." → "Shein"); la descripción original no se toca
  `ALTER TABLE movimientos ADD COLUMN IF NOT EXISTS nota text`,
];
