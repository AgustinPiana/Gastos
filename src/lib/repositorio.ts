import { db } from "./db";
import type { Destino, Regla } from "./reglas";
import { normalizarComercio } from "./formato";
import type { FilaSaldo } from "./saldo";
import type { Fuente, Movimiento, TipoMovimiento } from "./tipos";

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
      AND fuente <> 'planilla' -- la planilla vieja solo tiene lo compartido: entra en el saldo, no en el dashboard
    ORDER BY fecha`);
}

// ─── Saldo con tu pareja ────────────────────────────────────────────────────

export async function filasDeSaldo(): Promise<FilaSaldo[]> {
  const b = await db();
  return b.query(`
    SELECT id, to_char(fecha, 'YYYY-MM-DD') AS fecha, fuente, tipo, descripcion, categoria, moneda,
      monto::float8 AS monto, coalesce(monto_ars, 0)::float8 AS "montoArs",
      pagado_por AS "pagadoPor", parte_mia::float8 AS "parteMia"
    FROM movimientos
    WHERE destino = 'compartido' OR tipo = 'pago_pareja'`);
}

/**
 * Un "saldamos" cargado a mano y la transferencia real que después aparece en Mercado Pago
 * son el mismo pago: al importar la transferencia, se quita el manual (mismo monto, ±10 días).
 */
export async function quitarPagosManualesRepetidos(importados: MovimientoConfirmado[]): Promise<number> {
  const b = await db();
  let quitados = 0;
  for (const p of importados.filter((m) => m.tipo === "pago_pareja" && m.fuente !== "manual")) {
    const filas = await b.query<{ id: string }>(
      `DELETE FROM movimientos WHERE id = (
         SELECT id FROM movimientos
         WHERE fuente = 'manual' AND tipo = 'pago_pareja' AND abs(monto_ars - $1) < 1
           AND abs(fecha - $2::date) <= 10
         ORDER BY abs(fecha - $2::date) LIMIT 1)
       RETURNING id`,
      [p.montoArs, p.fecha],
    );
    quitados += filas.length;
  }
  return quitados;
}

export async function hayPlanilla(): Promise<boolean> {
  const b = await db();
  const [{ n }] = await b.query<{ n: number }>(`SELECT count(*)::int AS n FROM movimientos WHERE fuente = 'planilla'`);
  return n > 0;
}

/** Reemplaza lo importado de la planilla vieja (se puede volver a importar sin duplicar). */
export async function reemplazarPlanilla(movs: MovimientoConfirmado[]): Promise<number> {
  const b = await db();
  await b.query(`DELETE FROM movimientos WHERE fuente = 'planilla'`);
  return (await guardarMovimientos(movs)).nuevos;
}

// ─── Movimientos: listar y corregir ─────────────────────────────────────────

export interface FiltroMovimientos {
  periodo?: string;
  texto?: string;
  destino?: "personal" | "compartido";
  soloSinCategoria?: boolean;
}

export interface MovimientoListado {
  id: string;
  fecha: string;
  periodo: string;
  fuente: Fuente;
  tipo: TipoMovimiento;
  descripcion: string;
  comercio: string;
  moneda: string;
  monto: number;
  montoArs: number;
  destino: Destino | null;
  categoria: string | null;
  pagadoPor: "yo" | "pareja";
  parteMia: number;
}

export async function listarMovimientos(f: FiltroMovimientos): Promise<MovimientoListado[]> {
  const b = await db();
  const cond = ["fuente <> 'planilla'"];
  const params: unknown[] = [];
  if (f.periodo) cond.push(`periodo = $${params.push(f.periodo)}`);
  if (f.texto) {
    const n = params.push(`%${f.texto}%`);
    cond.push(`(comercio ILIKE $${n} OR descripcion ILIKE $${n})`);
  }
  if (f.destino) cond.push(`destino = $${params.push(f.destino)}`);
  if (f.soloSinCategoria) cond.push(`tipo IN ('gasto', 'reintegro') AND coalesce(categoria, 'Otros') = 'Otros'`);
  return b.query(`
    SELECT id, to_char(fecha, 'YYYY-MM-DD') AS fecha, periodo, fuente, tipo, descripcion, comercio, moneda,
      monto::float8 AS monto, coalesce(monto_ars, 0)::float8 AS "montoArs", destino, categoria,
      pagado_por AS "pagadoPor", parte_mia::float8 AS "parteMia"
    FROM movimientos WHERE ${cond.join(" AND ")}
    ORDER BY fecha DESC, id LIMIT 1000`, params);
}

export async function periodosCargados(): Promise<string[]> {
  const b = await db();
  const filas = await b.query<{ periodo: string }>(
    `SELECT DISTINCT periodo FROM movimientos WHERE fuente <> 'planilla' ORDER BY periodo DESC`,
  );
  return filas.map((f) => f.periodo);
}

export interface CambioMovimiento {
  destino?: Destino;
  categoria?: string;
  parteMia?: number;
  pagadoPor?: "yo" | "pareja";
}

export async function actualizarMovimiento(id: string, c: CambioMovimiento): Promise<void> {
  const b = await db();
  const sets: string[] = [];
  const params: unknown[] = [id];
  if (c.destino) sets.push(`destino = $${params.push(c.destino)}`);
  if (c.categoria) sets.push(`categoria = $${params.push(c.categoria)}`);
  if (c.parteMia !== undefined) sets.push(`parte_mia = $${params.push(c.parteMia)}`);
  if (c.pagadoPor) sets.push(`pagado_por = $${params.push(c.pagadoPor)}`);
  if (!sets.length) return;
  await b.query(`UPDATE movimientos SET ${sets.join(", ")} WHERE id = $1`, params);
}

/** Solo se quita lo cargado a mano: lo importado volvería a aparecer al subir el archivo. */
export async function quitarMovimientoManual(id: string): Promise<boolean> {
  const b = await db();
  const filas = await b.query(`DELETE FROM movimientos WHERE id = $1 AND fuente = 'manual' RETURNING id`, [id]);
  return filas.length > 0;
}

// ─── Reglas: editar desde la app ────────────────────────────────────────────

export async function actualizarRegla(id: number, r: ReglaNueva): Promise<void> {
  const b = await db();
  await b.query(
    `UPDATE reglas SET patron = $2, coincidencia = $3, fuente = $4, destino = $5, categoria = $6, origen = $7 WHERE id = $1`,
    [id, r.patron, r.coincidencia, r.fuente, r.destino, r.categoria, r.origen],
  );
}

export async function quitarRegla(id: number): Promise<void> {
  const b = await db();
  await b.query(`DELETE FROM reglas WHERE id = $1`, [id]);
}

/**
 * Aplica una regla a los gastos ya guardados que coinciden. Si cambia el destino, la parte vuelve
 * al valor por defecto (mitad en compartido, todo en personal). "Preguntar" no toca el destino.
 */
export async function aplicarReglaAGuardados(r: ReglaNueva): Promise<number> {
  const b = await db();
  const patron = normalizarComercio(r.patron);
  const params: unknown[] = [patron, r.categoria];
  const cond = [
    r.coincidencia === "exacto" ? `comercio = $1` : `comercio LIKE '%' || $1 || '%'`,
    `tipo IN ('gasto', 'reintegro')`,
    `fuente NOT IN ('planilla', 'manual')`,
  ];
  let sets = `categoria = coalesce($2, categoria)`;
  if (r.destino !== "preguntar") {
    const n = params.push(r.destino);
    sets += `, parte_mia = CASE WHEN destino IS DISTINCT FROM $${n} THEN (CASE WHEN $${n} = 'compartido' THEN 50 ELSE 100 END) ELSE parte_mia END, destino = $${n}`;
  }
  if (r.fuente) cond.push(`fuente = $${params.push(r.fuente)}`);
  const filas = await b.query(`UPDATE movimientos SET ${sets} WHERE ${cond.join(" AND ")} RETURNING id`, params);
  return filas.length;
}

/** Gastos que quedaron en "Otros" (por ejemplo, guardados de apuro): para clasificarlos después. */
export async function contarSinCategoria(): Promise<number> {
  const b = await db();
  const [{ n }] = await b.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM movimientos
     WHERE tipo IN ('gasto', 'reintegro') AND fuente <> 'planilla' AND coalesce(categoria, 'Otros') = 'Otros'`,
  );
  return n;
}

export async function comercioYDestino(id: string): Promise<{ comercio: string; destino: Destino | null } | null> {
  const b = await db();
  const [f] = await b.query<{ comercio: string; destino: Destino | null }>(`SELECT comercio, destino FROM movimientos WHERE id = $1`, [id]);
  return f ?? null;
}
