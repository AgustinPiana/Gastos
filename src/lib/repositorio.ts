import { db } from "./db";
import type { Destino, Regla } from "./reglas";
import type { Movimiento } from "./tipos";

/** Un movimiento tal como queda después de la validación. */
export interface MovimientoConfirmado extends Movimiento {
  destino: Destino | null;
  categoria: string | null;
  pagadoPor: "yo" | "pareja";
  /** Porcentaje que me corresponde: 100 en lo personal, 50 por defecto en lo compartido. */
  parteMia: number;
}

export type ReglaNueva = Omit<Regla, "id">;

export async function obtenerReglas(): Promise<Regla[]> {
  const b = await db();
  return b.query<Regla>(
    `SELECT id, patron, coincidencia, fuente, destino, categoria, origen FROM reglas ORDER BY patron`,
  );
}

export async function idsExistentes(ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const b = await db();
  const filas = await b.query<{ id: string }>(`SELECT id FROM movimientos WHERE id = ANY($1::text[])`, [ids]);
  return new Set(filas.map((f) => f.id));
}

/** Guarda reglas: si ya hay una con el mismo patrón, la reemplaza (la última corrección manda). */
export async function guardarReglas(reglas: ReglaNueva[]): Promise<number> {
  const b = await db();
  for (const r of reglas) {
    await b.query(
      `INSERT INTO reglas (patron, coincidencia, fuente, destino, categoria, origen)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (patron, coincidencia, fuente)
       DO UPDATE SET destino = EXCLUDED.destino, categoria = EXCLUDED.categoria, origen = EXCLUDED.origen`,
      [r.patron, r.coincidencia, r.fuente, r.destino, r.categoria, r.origen],
    );
  }
  return reglas.length;
}

const COLUMNAS = [
  "id", "fuente", "fecha", "periodo", "descripcion", "comercio", "monto", "moneda", "monto_ars", "tc",
  "tc_estimado", "cuota_actual", "cuota_total", "tipo", "referencia", "archivo", "destino", "categoria",
  "pagado_por", "parte_mia",
] as const;

const valores = (m: MovimientoConfirmado) => [
  m.id, m.fuente, m.fecha, m.periodo, m.descripcion, m.comercio, m.monto, m.moneda, m.montoArs,
  m.cambio?.tc ?? null, m.cambio?.estimado ?? false, m.cuota?.actual ?? null, m.cuota?.total ?? null,
  m.tipo, m.referencia, m.archivo, m.destino, m.categoria, m.pagadoPor, m.parteMia,
];

/**
 * Inserta los movimientos confirmados. Los que ya estaban (mismo id) se saltean:
 * subir el mismo archivo dos veces no duplica nada.
 */
export async function guardarMovimientos(movs: MovimientoConfirmado[]): Promise<{ nuevos: number; repetidos: number }> {
  const b = await db();
  let nuevos = 0;
  // de a tandas, para no pasar el límite de parámetros de Postgres
  for (let i = 0; i < movs.length; i += 200) {
    const tanda = movs.slice(i, i + 200);
    const params: unknown[] = [];
    const filas = tanda.map((m) => {
      const v = valores(m);
      const marcas = v.map((x) => `$${params.push(x)}`);
      return `(${marcas.join(", ")})`;
    });
    const insertados = await b.query<{ id: string }>(
      `INSERT INTO movimientos (${COLUMNAS.join(", ")}) VALUES ${filas.join(", ")}
       ON CONFLICT (id) DO NOTHING RETURNING id`,
      params,
    );
    nuevos += insertados.length;
  }
  return { nuevos, repetidos: movs.length - nuevos };
}

export interface TotalMes {
  periodo: string;
  personal: number;
  compartido: number;
  /** Lo que te toca de lo compartido. */
  compartidoMio: number;
  movimientos: number;
}

/** Totales por mes de lo que cuenta como gasto. */
export async function totalesPorMes(): Promise<TotalMes[]> {
  const b = await db();
  return b.query<TotalMes>(`
    SELECT periodo,
      coalesce(sum(monto_ars) FILTER (WHERE destino = 'personal'), 0)::float8 AS personal,
      coalesce(sum(monto_ars) FILTER (WHERE destino = 'compartido'), 0)::float8 AS compartido,
      coalesce(sum(monto_ars * parte_mia / 100) FILTER (WHERE destino = 'compartido'), 0)::float8 AS "compartidoMio",
      count(*)::int AS movimientos
    FROM movimientos
    WHERE tipo IN ('gasto', 'reintegro', 'impuesto')
    GROUP BY periodo ORDER BY periodo DESC`);
}

/** Movimientos de los últimos 13 meses, para el dashboard. */
export async function movimientosParaAnalisis(): Promise<import("./analisis").FilaAnalisis[]> {
  const b = await db();
  return b.query(`
    SELECT to_char(fecha, 'YYYY-MM-DD') AS fecha, periodo, fuente, tipo, descripcion, comercio,
      coalesce(monto_ars, 0)::float8 AS "montoArs", destino, categoria, parte_mia::float8 AS "parteMia"
    FROM movimientos
    WHERE periodo >= to_char(now() - interval '13 months', 'YYYY-MM')
    ORDER BY fecha`);
}
