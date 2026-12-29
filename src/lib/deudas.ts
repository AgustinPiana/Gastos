import type { Rol } from "./acceso";
import { db } from "./db";
import { DEVOLUCION, type CategoriaIngreso } from "./ingresos";
import { nuevoManual, hoyAR } from "./manual";
import type { Medio } from "./medios";
import type { MovimientoConfirmado } from "./repositorio";

/**
 * "Me deben" e ingresos (lo usa Ailu).
 *
 * Si pagaste un restorán de $30.000 con dos amigas, el gasto tuyo son $10.000: los otros $20.000
 * quedan como deudas (una por persona) hasta que te los pagan. El gasto se guarda entero, como
 * vino del resumen; lo que te deben se descuenta al mostrar y al sumar.
 *
 * Cuando te pagan, la deuda se marca cobrada. Si se sabe con qué transferencia (un ingreso de
 * Mercado Pago), queda enlazada y ese ingreso pasa a la categoría "Devolución": no suma como
 * ingreso, porque la plata ya estaba descontada del gasto.
 */


/** SQL: lo que te deben de un gasto personal (se resta del monto). Usar con la tabla movimientos sin alias. */
export const SQL_LE_DEBEN = `(CASE WHEN movimientos.destino IS DISTINCT FROM 'compartido'
  THEN (SELECT coalesce(sum(d.monto), 0) FROM deudas d WHERE d.movimiento_id = movimientos.id) ELSE 0 END)`;

export interface Deuda {
  id: number;
  movimientoId: string;
  quien: string;
  monto: number;
  cobradaEl: string | null;
  cobroId: string | null;
  /** el gasto: nombre, fecha y total */
  gasto: string;
  fecha: string;
  total: number;
}

const SELECT_DEUDA = `
  SELECT d.id, d.movimiento_id AS "movimientoId", d.quien, d.monto::float8 AS monto,
    to_char(d.cobrada_el, 'YYYY-MM-DD') AS "cobradaEl", d.cobro_id AS "cobroId",
    coalesce(m.nota, m.descripcion) AS gasto, to_char(m.fecha, 'YYYY-MM-DD') AS fecha, coalesce(m.monto_ars, 0)::float8 AS total
  FROM deudas d JOIN movimientos m ON m.id = d.movimiento_id`;

/** Las deudas de los gastos de esta persona: pendientes (todas) o las de unos gastos puntuales. */
export async function deudasPendientes(rol: Rol): Promise<Deuda[]> {
  const b = await db();
  return b.query(`${SELECT_DEUDA} WHERE d.de = $1 AND d.cobrada_el IS NULL ORDER BY m.fecha, d.id`, [rol]);
}

export async function deudasDeGastos(rol: Rol, ids: string[]): Promise<Deuda[]> {
  if (!ids.length) return [];
  const b = await db();
  return b.query(`${SELECT_DEUDA} WHERE d.de = $1 AND d.movimiento_id = ANY($2) ORDER BY d.id`, [rol, ids]);
}

/** Deudas que se cobraron en un mes (para mostrar junto a los ingresos). */
export async function deudasCobradasEn(rol: Rol, periodo: string): Promise<Deuda[]> {
  const b = await db();
  return b.query(`${SELECT_DEUDA} WHERE d.de = $1 AND to_char(d.cobrada_el, 'YYYY-MM') = $2 ORDER BY d.cobrada_el DESC, d.id`, [rol, periodo]);
}

export type ErrorDeuda = "no-es-tuyo" | "no-es-gasto" | "supera-el-total" | "datos";

/**
 * Deja las deudas pendientes de un gasto como dice la lista (las que ya te pagaron no se tocan).
 * Solo en gastos personales de quien los carga.
 */
export async function guardarDeudas(rol: Rol, movimientoId: string, lista: { quien: string; monto: number }[]): Promise<ErrorDeuda | null> {
  const b = await db();
  const [g] = await b.query<{ de: string; destino: string | null; tipo: string; total: number; cobradas: number }>(
    `SELECT de, destino, tipo, coalesce(monto_ars, 0)::float8 AS total,
       (SELECT coalesce(sum(monto), 0) FROM deudas WHERE movimiento_id = $1 AND cobrada_el IS NOT NULL)::float8 AS cobradas
     FROM movimientos WHERE id = $1`, [movimientoId]);
  if (!g || g.de !== rol) return "no-es-tuyo";
  if (g.tipo !== "gasto" || g.destino === "compartido") return "no-es-gasto";
  const limpias = lista.map((x) => ({ quien: x.quien.trim().slice(0, 60), monto: Math.round(x.monto * 100) / 100 }));
  if (limpias.some((x) => !x.quien || !(x.monto > 0))) return "datos";
  if (limpias.reduce((s, x) => s + x.monto, 0) + g.cobradas > g.total + 0.5) return "supera-el-total";
  await b.query(`DELETE FROM deudas WHERE movimiento_id = $1 AND cobrada_el IS NULL`, [movimientoId]);
  for (const x of limpias) {
    await b.query(`INSERT INTO deudas (movimiento_id, de, quien, monto) VALUES ($1, $2, $3, $4)`, [movimientoId, rol, x.quien, x.monto]);
  }
  return null;
}

/** Te pagaron. Con `cobroId`, el ingreso con que te pagaron (pasa a "Devolución"); si no, dónde te entró. */
export async function marcarCobrada(rol: Rol, deudaId: number, cobroId: string | null = null, medio: Medio | null = null): Promise<boolean> {
  const b = await db();
  if (cobroId) {
    const [ing] = await b.query<{ fecha: string }>(
      `UPDATE movimientos SET categoria = $3 WHERE id = $1 AND de = $2 AND tipo = 'ingreso'
       RETURNING to_char(fecha, 'YYYY-MM-DD') AS fecha`, [cobroId, rol, DEVOLUCION]);
    if (!ing) return false;
    const f = await b.query(`UPDATE deudas SET cobrada_el = $3, cobro_id = $4 WHERE id = $1 AND de = $2 RETURNING id`, [deudaId, rol, ing.fecha, cobroId]);
    return f.length > 0;
  }
  const f = await b.query(`UPDATE deudas SET cobrada_el = $3, medio = $4 WHERE id = $1 AND de = $2 AND cobrada_el IS NULL RETURNING id`, [deudaId, rol, hoyAR(), medio]);
  return f.length > 0;
}

/** Vuelve a pendiente. Si el ingreso enlazado no salda otra deuda, deja de ser "Devolución". */
export async function desmarcarCobrada(rol: Rol, deudaId: number): Promise<void> {
  const b = await db();
  const [d] = await b.query<{ cobro: string | null }>(
    `UPDATE deudas n SET cobrada_el = NULL, cobro_id = NULL, medio = NULL FROM deudas v
     WHERE n.id = v.id AND n.id = $1 AND n.de = $2 RETURNING v.cobro_id AS cobro`, [deudaId, rol]);
  if (d?.cobro) await soltarIngreso(d.cobro);
}

async function soltarIngreso(cobroId: string) {
  const b = await db();
  await b.query(
    `UPDATE movimientos SET categoria = NULL WHERE id = $1 AND categoria = $2
       AND NOT EXISTS (SELECT 1 FROM deudas WHERE cobro_id = $1)`, [cobroId, DEVOLUCION]);
}

// ─── Ingresos ───────────────────────────────────────────────────────────────

export interface Ingreso {
  id: string;
  fecha: string;
  fuente: string;
  descripcion: string;
  nota: string | null;
  categoria: string | null;
  /** positivo: lo que entró */
  monto: number;
  /** si salda deudas: de quién */
  saldaA: string[];
}

export async function ingresosDelMes(rol: Rol, periodo: string): Promise<Ingreso[]> {
  const b = await db();
  return b.query(`
    SELECT id, to_char(fecha, 'YYYY-MM-DD') AS fecha, fuente, descripcion, nota, categoria,
      (-coalesce(monto_ars, 0))::float8 AS monto,
      coalesce((SELECT array_agg(d.quien ORDER BY d.id) FROM deudas d WHERE d.cobro_id = movimientos.id), '{}') AS "saldaA"
    FROM movimientos
    WHERE de = $1 AND tipo = 'ingreso' AND periodo = $2
    ORDER BY fecha DESC, id`, [rol, periodo]);
}

/** Meses con ingresos o con deudas cobradas, del más nuevo al más viejo. */
export async function periodosDeIngresos(rol: Rol): Promise<string[]> {
  const b = await db();
  const filas = await b.query<{ periodo: string }>(`
    SELECT periodo FROM movimientos WHERE de = $1 AND tipo = 'ingreso'
    UNION SELECT to_char(cobrada_el, 'YYYY-MM') FROM deudas WHERE de = $1 AND cobrada_el IS NOT NULL
    ORDER BY 1 DESC`, [rol]);
  return filas.map((f) => f.periodo);
}

export function ingresoManual(rol: Rol, d: { fecha: string; descripcion: string; monto: number; categoria: string; medio?: Medio | null }): MovimientoConfirmado {
  return nuevoManual(d.fecha, d.descripcion, -d.monto, { tipo: "ingreso", categoria: d.categoria, destino: null, pagadoPor: rol, parteMia: 100, de: rol, medio: d.medio });
}

export async function cambiarCategoriaIngreso(rol: Rol, id: string, categoria: CategoriaIngreso): Promise<void> {
  const b = await db();
  await b.query(`UPDATE movimientos SET categoria = $3 WHERE id = $1 AND de = $2 AND tipo = 'ingreso' AND categoria IS DISTINCT FROM $4`,
    [id, rol, categoria, DEVOLUCION]);
}

/**
 * Para cada deuda pendiente, un ingreso que podría ser el pago: mismo monto (±$1), sin enlazar,
 * desde la fecha del gasto hasta 90 días después. Cada ingreso se sugiere una sola vez.
 */
export async function sugerirCobros(rol: Rol, pendientes: Deuda[]): Promise<Map<number, Ingreso>> {
  const sugerencias = new Map<number, Ingreso>();
  if (!pendientes.length) return sugerencias;
  const b = await db();
  const libres = await b.query<Ingreso>(`
    SELECT id, to_char(fecha, 'YYYY-MM-DD') AS fecha, fuente, descripcion, nota, categoria,
      (-coalesce(monto_ars, 0))::float8 AS monto, '{}'::text[] AS "saldaA"
    FROM movimientos
    WHERE de = $1 AND tipo = 'ingreso' AND categoria IS DISTINCT FROM $2 AND fecha >= $3::date
    ORDER BY fecha`, [rol, DEVOLUCION, pendientes.reduce((m, d) => (d.fecha < m ? d.fecha : m), pendientes[0].fecha)]);
  const usados = new Set<string>();
  const dias = (a: string, b2: string) => (Date.parse(a) - Date.parse(b2)) / 86_400_000;
  for (const d of pendientes) {
    const i = libres.find((x) => !usados.has(x.id) && Math.abs(x.monto - d.monto) < 1 && dias(x.fecha, d.fecha) >= 0 && dias(x.fecha, d.fecha) <= 90);
    if (i) { usados.add(i.id); sugerencias.set(d.id, i); }
  }
  return sugerencias;
}

/**
 * Al importar: si marcaste "me pagó" a mano y después llega la transferencia en el resumen
 * (mismo monto, hasta 10 días de diferencia), se enlazan solas.
 */
export async function enlazarCobrosImportados(rol: Rol, movs: MovimientoConfirmado[]): Promise<number> {
  const ingresos = movs.filter((m) => m.tipo === "ingreso" && m.montoArs !== null);
  if (!ingresos.length) return 0;
  const b = await db();
  const sueltas = await b.query<{ id: number; monto: number; cobradaEl: string }>(
    `SELECT id, monto::float8 AS monto, to_char(cobrada_el, 'YYYY-MM-DD') AS "cobradaEl"
     FROM deudas WHERE de = $1 AND cobrada_el IS NOT NULL AND cobro_id IS NULL
       AND medio IS DISTINCT FROM 'efectivo' ORDER BY cobrada_el`, [rol]);
  let n = 0;
  const usados = new Set<string>();
  for (const d of sueltas) {
    const i = ingresos.find((m) => !usados.has(m.id) && Math.abs(-m.montoArs! - d.monto) < 1
      && Math.abs(Date.parse(m.fecha) - Date.parse(d.cobradaEl)) <= 10 * 86_400_000);
    if (!i) continue;
    usados.add(i.id);
    if (await marcarCobradaConIngreso(rol, d.id, i.id)) n++;
  }
  return n;
}

async function marcarCobradaConIngreso(rol: Rol, deudaId: number, cobroId: string): Promise<boolean> {
  const b = await db();
  const [ing] = await b.query(`UPDATE movimientos SET categoria = $3 WHERE id = $1 AND de = $2 AND tipo = 'ingreso' RETURNING id`, [cobroId, rol, DEVOLUCION]);
  if (!ing) return false;
  await b.query(`UPDATE deudas SET cobro_id = $2 WHERE id = $1`, [deudaId, cobroId]);
  return true;
}
