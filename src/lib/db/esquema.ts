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
  // 2026-12: una regla también puede ponerle nombre al gasto
  `ALTER TABLE reglas ADD COLUMN IF NOT EXISTS nombre text`,
  // 2026-12: gastos que no cuentan. Se guarda el tipo que tenían para poder volver a contarlos
  `ALTER TABLE movimientos ADD COLUMN IF NOT EXISTS tipo_antes text`,
  `CREATE TABLE IF NOT EXISTS migraciones (nombre text PRIMARY KEY, hecha_en timestamptz NOT NULL DEFAULT now())`,
  // 2026-12: "me deben". Pagaste por otros (un restorán con amigas): lo de ellas no es gasto tuyo,
  // queda como deuda hasta que te lo pagan. cobro_id es el ingreso que la saldó, si se sabe.
  `CREATE TABLE IF NOT EXISTS deudas (
    id            serial PRIMARY KEY,
    movimiento_id text NOT NULL REFERENCES movimientos(id) ON DELETE CASCADE,
    de            text NOT NULL,
    quien         text NOT NULL,
    monto         numeric(14,2) NOT NULL CHECK (monto > 0),
    cobrada_el    date,
    cobro_id      text REFERENCES movimientos(id) ON DELETE SET NULL,
    creada_en     timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS deudas_movimiento ON deudas (movimiento_id)`,
  // 2026-12: compras en cuotas cargadas a mano (las que no vienen en un resumen importado).
  // Dicen lo que falta pagar; cada una pasa a ser gasto en su mes. parte_mia es la del titular, como en movimientos.
  `CREATE TABLE IF NOT EXISTS cuotas_cargadas (
    id            serial PRIMARY KEY,
    de            text NOT NULL,
    nombre        text NOT NULL,
    monto         numeric(14,2) NOT NULL CHECK (monto > 0),
    proxima       integer NOT NULL CHECK (proxima >= 1),
    total         integer NOT NULL CHECK (total >= proxima),
    periodo       text NOT NULL,
    destino       text NOT NULL,
    parte_mia     numeric(5,2) NOT NULL DEFAULT 100,
    creada_en     timestamptz NOT NULL DEFAULT now()
  )`,
  // 2026-12: proyección. Lo que cada uno prefiere poner a mano (null = lo calcula Linguini)
  `CREATE TABLE IF NOT EXISTS proyeccion_ajustes (
    de            text PRIMARY KEY,
    ingreso       numeric(14,2),
    gasto         numeric(14,2),
    aguinaldo     boolean NOT NULL DEFAULT false
  )`,
  // 2026-12: papelera. Guarda el movimiento entero (y lo que te debían de él) para poder recuperarlo,
  // y su id para que no vuelva a entrar al subir otra vez el mismo resumen.
  `CREATE TABLE IF NOT EXISTS borrados (
    id            text PRIMARY KEY,
    datos         jsonb NOT NULL,
    deudas        jsonb NOT NULL DEFAULT '[]',
    borrado_por   text NOT NULL,
    borrado_en    timestamptz NOT NULL DEFAULT now()
  )`,
  // 2026-12: haber. Con qué se pagó o dónde entró (efectivo, mercadopago, credito; null = no se sabe).
  // medio_a, solo en pases entre cuentas propias: a dónde fue la plata.
  `ALTER TABLE movimientos ADD COLUMN IF NOT EXISTS medio text`,
  `ALTER TABLE movimientos ADD COLUMN IF NOT EXISTS medio_a text`,
  `ALTER TABLE deudas ADD COLUMN IF NOT EXISTS medio text`,
  // lo que tenía cada uno el día que empezó a contar (credito = lo que debía)
  `CREATE TABLE IF NOT EXISTS haber_inicial (
    de            text PRIMARY KEY,
    desde         date NOT NULL,
    efectivo      numeric(14,2) NOT NULL,
    mercadopago   numeric(14,2) NOT NULL,
    credito       numeric(14,2) NOT NULL
  )`,
  // 2026-12: cada cuota cargada cuenta como gasto en su mes (ver db/cuotas.ts)
  `ALTER TABLE cuotas_cargadas ADD COLUMN IF NOT EXISTS categoria text`,
  // 2026-12: las que vinieron de la planilla propia, para poder reemplazarlas al volver a subirla
  `ALTER TABLE cuotas_cargadas ADD COLUMN IF NOT EXISTS origen text`,
  // 2026-12: categorías que se pasaron a otro grupo desde Reglas
  `CREATE TABLE IF NOT EXISTS grupos_de_categoria (categoria text PRIMARY KEY, grupo text NOT NULL)`,
];

/**
 * Cambios de datos que se hacen una sola vez, después de sembrar las reglas
 * (así, si después se borra o cambia algo a mano, no vuelve).
 */
export const MIGRACIONES: { nombre: string; sentencias: string[] }[] = [
  {
    // los pagos "EBANX S.A." de Mercado Pago son viajes en Uber
    nombre: "2026-12-ebanx-es-uber",
    sentencias: [
      `INSERT INTO reglas (patron, coincidencia, fuente, destino, categoria, origen, nombre)
       VALUES ('ebanx', 'contiene', NULL, 'personal', 'Transporte', 'inicial', 'Uber')
       ON CONFLICT (patron, coincidencia, fuente) DO UPDATE SET categoria = 'Transporte', nombre = 'Uber'`,
      `UPDATE movimientos SET categoria = 'Transporte', nota = coalesce(nota, 'Uber')
       WHERE comercio LIKE '%ebanx%' AND tipo IN ('gasto', 'reintegro') AND fuente NOT IN ('planilla', 'manual')
         AND coalesce(categoria, 'Otros') = 'Otros'`,
    ],
  },
  {
    // "Otros" pasa a ser una categoría elegida a propósito; lo pendiente queda "Sin categoría".
    // Lo importado en "Otros" era pendiente; lo cargado a mano y la planilla vieja, elegido.
    nombre: "2026-12-sin-categoria",
    sentencias: [
      `UPDATE movimientos SET categoria = 'Sin categoría'
       WHERE (categoria IS NULL OR categoria = 'Otros') AND tipo IN ('gasto', 'reintegro')
         AND fuente NOT IN ('planilla', 'manual')`,
    ],
  },
  {
    // categorías nuevas: Internet (sin teléfono), Seguro incendio (el del auto va a Auto),
    // Delivery, y Municipal (que la planilla vieja mandaba a Casa)
    nombre: "2026-12-categorias-v2",
    sentencias: [
      ...["movimientos", "reglas"].flatMap((t) => [
        `UPDATE ${t} SET categoria = 'Internet' WHERE categoria = 'Internet y teléfono'`,
        `UPDATE ${t} SET categoria = 'Delivery' WHERE categoria = 'Comida afuera y delivery'`,
      ]),
      `UPDATE movimientos SET categoria = 'Auto'
       WHERE categoria = 'Seguros' AND (descripcion ILIKE '%auto%' OR comercio ILIKE '%auto%' OR nota ILIKE '%auto%')`,
      `UPDATE movimientos SET categoria = 'Seguro incendio' WHERE categoria = 'Seguros'`,
      `UPDATE reglas SET categoria = 'Auto' WHERE categoria = 'Seguros' AND (patron ILIKE '%auto%' OR nombre ILIKE '%auto%')`,
      `UPDATE reglas SET categoria = 'Seguro incendio' WHERE categoria = 'Seguros'`,
      `UPDATE movimientos SET categoria = 'Municipal'
       WHERE categoria = 'Casa' AND (descripcion ILIKE '%municip%' OR comercio ILIKE '%municip%' OR nota ILIKE '%municip%')`,
    ],
  },
  {
    // el Haber iba a contar recién desde el 1 de enero; se empezó a usar antes
    nombre: "2026-12-haber-desde-ya",
    sentencias: [`UPDATE haber_inicial SET desde = '2026-12-30' WHERE desde = '2027-01-01'`],
  },
  {
    // lo que el titular le transfirió, en la planilla ya cargada (misma regla que DEL_OTRO en planilla-propia.ts)
    nombre: "2026-12-transferencias-no-son-ingreso",
    sentencias: [
      `UPDATE movimientos SET categoria = 'Devolución'
       WHERE fuente = 'planilla_propia' AND tipo = 'ingreso' AND descripcion ~* '^(transf|prest[oó]).*\\magus'`,
    ],
  },
  {
    // la plata que prestó Mercado Crédito no es un ingreso (misma regla que en planilla-propia.ts)
    nombre: "2026-12-prestamo-no-es-ingreso",
    sentencias: [
      `UPDATE movimientos SET categoria = 'Préstamo'
       WHERE fuente = 'planilla_propia' AND tipo = 'ingreso' AND descripcion ~* '^mercado cr[eé]dito'`,
    ],
  },
];
