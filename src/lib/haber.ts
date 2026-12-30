import type { Rol } from "./acceso";
import { db } from "./db";
import { redondear } from "./formato";
import { hoyAR, nuevoManual } from "./manual";
import { INICIO_HABER, PASES, type Medio, type Pase } from "./medios";
import type { MovimientoConfirmado } from "./repositorio";
import type { Fuente, TipoMovimiento } from "./tipos";

/**
 * Haber: cuánta plata tiene una persona en efectivo y en Mercado Pago, y cuánto debe de crédito.
 *
 * Parte de lo que tenía un día (haber_inicial) y le aplica todo lo que pasó desde ahí:
 *  - lo que pagó (personal, o compartido entero si lo pagó ella: lo que le deben va en Compartidos);
 *  - lo que entró, la plata que se pasaron entre los dos y lo que le devolvieron otros;
 *  - los pases entre sus cuentas (medio → medio_a), que no son gasto.
 * El crédito es una deuda: suma lo comprado con tarjeta y las cuotas cargadas que faltan, y baja
 * recién cuando se anota un pago. Que pase el mes no la baja: la cuota puede estar sin pagar.
 *
 * Lo que no dice con qué se pagó no se adivina: queda en "sinMedio" para preguntarlo.
 */

export interface Flujo {
  id: string;
  fecha: string;
  nombre: string;
  tipo: TipoMovimiento | "devolucion";
  fuente: Fuente;
  /** positivo: le entró plata; negativo: le salió */
  monto: number;
  medio: Medio | null;
  /** en un pase, a dónde fue */
  medioA: Medio | null;
  /** el medio se puede elegir (lo importado ya lo dice) */
  editable: boolean;
}

export interface Saldos { efectivo: number; mercadopago: number; /** lo que debe */ credito: number }

export interface Haber extends Saldos {
  desde: string;
  /** efectivo + Mercado Pago */
  total: number;
  /** parte de la deuda que entró por Cuotas */
  cuotas: number;
  /** del más nuevo al más viejo */
  flujos: Flujo[];
  sinMedio: Flujo[];
}

export function aplicar(inicial: Saldos, flujos: Flujo[], cuotas: number): Saldos {
  const s = { ...inicial, credito: inicial.credito + cuotas };
  const sumar = (m: Medio, monto: number) => { if (m === "credito") s.credito -= monto; else s[m] += monto; };
  for (const f of flujos) {
    if (!f.medio) continue;
    sumar(f.medio, f.monto);
    if (f.medioA) sumar(f.medioA, -f.monto);
  }
  return { efectivo: redondear(s.efectivo), mercadopago: redondear(s.mercadopago), credito: redondear(s.credito) };
}

async function flujosDesde(rol: Rol, desde: string): Promise<Flujo[]> {
  const b = await db();
  return b.query<Flujo>(`
    SELECT *, (fuente = 'manual' AND "medioA" IS NULL) AS editable FROM (
      SELECT id, to_char(fecha, 'YYYY-MM-DD') AS fecha, coalesce(nullif(nota, ''), descripcion) AS nombre, tipo, fuente,
        -- entre ustedes, el signo está guardado desde el titular
        (CASE WHEN tipo = 'pago_pareja' AND $1 = 'pareja' THEN monto_ars ELSE -monto_ars END)::float8 AS monto,
        CASE WHEN fuente = 'mercadopago' AND (de = $1 OR tipo = 'pago_pareja') THEN 'mercadopago'
             WHEN fuente IN ('santander', 'macro') AND de = $1 THEN 'credito'
             ELSE medio END AS medio,
        medio_a AS "medioA"
      FROM movimientos
      WHERE fecha BETWEEN $2::date AND $3::date AND fuente NOT IN ('planilla', 'planilla_propia') AND coalesce(monto_ars, 0) <> 0
        AND id NOT LIKE 'cuota:%' -- la compra entera ya es deuda (cuotasDesde): su gasto mensual no la suma otra vez
        AND (CASE WHEN tipo = 'pago_pareja' THEN TRUE WHEN destino = 'compartido' THEN pagado_por = $1 ELSE de = $1 END)
      UNION ALL
      -- te devolvieron y lo marcaste a mano; si se sabe con qué transferencia, ya está como ingreso
      SELECT 'deuda:' || d.id, to_char(d.cobrada_el, 'YYYY-MM-DD'), d.quien || ' te pagó', 'devolucion', 'manual', d.monto::float8, d.medio, NULL
      FROM deudas d WHERE d.de = $1 AND d.cobro_id IS NULL AND d.cobrada_el BETWEEN $2::date AND $3::date
    ) x ORDER BY fecha DESC, id`, [rol, desde, hoyAR()]);
}

/** Lo que falta pagar, desde ese mes, de las compras en cuotas que cargó esta persona (enteras: se las debe a la tarjeta). */
async function cuotasDesde(rol: Rol, dia: string): Promise<number> {
  const desde = dia < INICIO_HABER ? INICIO_HABER : dia; // las de antes ya están pagadas o en la planilla
  const b = await db();
  const filas = await b.query<{ monto: number; faltan: number; periodo: string }>(
    `SELECT monto::float8 AS monto, total - proxima + 1 AS faltan, periodo FROM cuotas_cargadas WHERE de = $1`, [rol]);
  const mes = (p: string) => Number(p.slice(0, 4)) * 12 + Number(p.slice(5, 7));
  return redondear(filas.reduce((s, c) => s + c.monto * Math.max(0, c.faltan - Math.max(0, mes(desde) - mes(c.periodo))), 0));
}

/** null si todavía no dijo cuánto tiene. */
export async function haberDe(rol: Rol): Promise<Haber | null> {
  const b = await db();
  const [i] = await b.query<Saldos & { desde: string }>(
    `SELECT to_char(desde, 'YYYY-MM-DD') AS desde, efectivo::float8 AS efectivo, mercadopago::float8 AS mercadopago, credito::float8 AS credito
     FROM haber_inicial WHERE de = $1`, [rol]);
  if (!i) return null;
  const [flujos, cuotas] = await Promise.all([flujosDesde(rol, i.desde), cuotasDesde(rol, i.desde)]);
  const s = aplicar(i, flujos, cuotas);
  return { ...s, desde: i.desde, total: redondear(s.efectivo + s.mercadopago), cuotas, flujos, sinMedio: flujos.filter((f) => !f.medio) };
}

/** Cuotas ya cargadas, para avisar que están incluidas al decir cuánto se debe. */
export const cuotasDelHaber = (rol: Rol) => cuotasDesde(rol, hoyAR());

/**
 * "Hoy tengo esto" (al empezar o para corregir). Vuelve a contar desde hoy: si después carga un gasto
 * viejo que se había olvidado, no se descuenta otra vez. Lo de hoy ya cargado se compensa,
 * para que el resultado sea justo lo que escribió.
 */
export async function guardarHaber(rol: Rol, real: Saldos): Promise<void> {
  const desde = hoyAR();
  const [flujos, cuotas] = await Promise.all([flujosDesde(rol, desde), cuotasDesde(rol, desde)]);
  const ya = aplicar({ efectivo: 0, mercadopago: 0, credito: 0 }, flujos, cuotas);
  const b = await db();
  await b.query(
    `INSERT INTO haber_inicial (de, desde, efectivo, mercadopago, credito) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (de) DO UPDATE SET desde = EXCLUDED.desde, efectivo = EXCLUDED.efectivo, mercadopago = EXCLUDED.mercadopago, credito = EXCLUDED.credito`,
    [rol, desde, redondear(real.efectivo - ya.efectivo), redondear(real.mercadopago - ya.mercadopago), redondear(real.credito - ya.credito)]);
}

/** Sacar o depositar efectivo, o pagar la tarjeta: cambia de lugar, no es un gasto. */
export function paseManual(rol: Rol, d: { fecha: string; monto: number; pase: Pase }): MovimientoConfirmado {
  const p = PASES[d.pase];
  return nuevoManual(d.fecha, p.texto, d.monto, { tipo: "transferencia_propia", pagadoPor: rol, parteMia: 100, de: rol, medio: p.de, medioA: p.a });
}

/** Con qué pagó algo cargado a mano. Solo quien puso (o recibió) la plata; el crédito, solo en gastos. */
export async function cambiarMedio(rol: Rol, id: string, medio: Medio): Promise<boolean> {
  const b = await db();
  if (id.startsWith("deuda:")) {
    if (medio === "credito") return false;
    return (await b.query(`UPDATE deudas SET medio = $3 WHERE id = $1 AND de = $2 AND cobrada_el IS NOT NULL AND cobro_id IS NULL RETURNING id`,
      [Number(id.slice(6)), rol, medio])).length > 0;
  }
  return (await b.query(
    `UPDATE movimientos SET medio = $3 WHERE id = $1 AND fuente = 'manual' AND medio_a IS NULL AND id NOT LIKE 'cuota:%'
       AND ($3 <> 'credito' OR tipo IN ('gasto', 'excluido'))
       AND (CASE WHEN tipo = 'pago_pareja' THEN TRUE WHEN destino = 'compartido' THEN pagado_por = $2 ELSE de = $2 END) RETURNING id`,
    [id, rol, medio])).length > 0;
}
