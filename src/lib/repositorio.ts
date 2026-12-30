import type { Rol } from "./acceso";
import { db } from "./db";
import { asentarCuotas } from "./db/cuotas";
import { hoyAR } from "./manual";
import { sumarMeses, type FilaCuota, type UltimoResumen } from "./cuotas";
import { grupoDe } from "./categorias";
import { SQL_LE_DEBEN } from "./deudas";
import { gruposDeCategorias } from "./grupos";
import type { Destino, Regla } from "./reglas";
import { normalizarComercio } from "./formato";
import type { Medio } from "./medios";
import type { Ajustes } from "./proyeccion";
import type { FilaSaldo } from "./saldo";
import type { Fuente, Movimiento, TipoMovimiento } from "./tipos";

/** Un movimiento tal como queda después de la validación. */
export interface MovimientoConfirmado extends Movimiento {
  destino: Destino | null;
  categoria: string | null;
  pagadoPor: "yo" | "pareja";
  /** Porcentaje que le corresponde al titular: 100 en lo personal, 50 por defecto en lo compartido. */
  parteMia: number;
  /** De quién es el gasto personal; lo importado es siempre del titular. */
  de?: Rol;
  /** Nombre propio (lo pone una regla o se escribe a mano). */
  nota?: string | null;
  /** Si no cuenta (tipo "excluido"): el tipo que tenía, para volver a contarlo. */
  tipoAntes?: TipoMovimiento | null;
  /** Con qué lo pagó quien lo pagó (ver haber.ts). */
  medio?: Medio | null;
  /** En un pase entre cuentas propias: a dónde fue. */
  medioA?: Medio | null;
}

export type ReglaNueva = Omit<Regla, "id">;

export async function obtenerReglas(): Promise<Regla[]> {
  const b = await db();
  return b.query<Regla>(
    `SELECT id, patron, coincidencia, fuente, destino, categoria, origen, nombre FROM reglas ORDER BY patron`,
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
      `INSERT INTO reglas (patron, coincidencia, fuente, destino, categoria, origen, nombre)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (patron, coincidencia, fuente)
       DO UPDATE SET destino = CASE WHEN EXCLUDED.destino = 'libre' THEN reglas.destino ELSE EXCLUDED.destino END,
         categoria = EXCLUDED.categoria, origen = EXCLUDED.origen,
         nombre = coalesce(EXCLUDED.nombre, reglas.nombre)`,
      [r.patron, r.coincidencia, r.fuente, r.destino, r.categoria, r.origen, r.nombre?.trim() || null],
    );
  }
  return reglas.length;
}

const COLUMNAS = [
  "id", "fuente", "fecha", "periodo", "descripcion", "comercio", "monto", "moneda", "monto_ars", "tc",
  "tc_estimado", "cuota_actual", "cuota_total", "tipo", "referencia", "archivo", "destino", "categoria",
  "pagado_por", "parte_mia", "de", "nota", "tipo_antes", "medio", "medio_a",
] as const;

const valores = (m: MovimientoConfirmado) => [
  m.id, m.fuente, m.fecha, m.periodo, m.descripcion, m.comercio, m.monto, m.moneda, m.montoArs,
  m.cambio?.tc ?? null, m.cambio?.estimado ?? false, m.cuota?.actual ?? null, m.cuota?.total ?? null,
  m.tipo, m.referencia, m.archivo, m.destino, m.categoria, m.pagadoPor, m.parteMia, m.de ?? "yo", m.nota ?? null, m.tipoAntes ?? null, m.medio ?? null, m.medioA ?? null,
];

/**
 * Inserta los movimientos confirmados. Los que ya estaban (mismo id) se saltean:
 * subir el mismo archivo dos veces no duplica nada.
 */
export async function guardarMovimientos(todos: MovimientoConfirmado[]): Promise<{ nuevos: number; repetidos: number }> {
  const b = await db();
  // lo que borraron no vuelve a entrar con el resumen: se recupera desde la papelera
  const fuera = await idsBorrados(todos.map((m) => m.id));
  const movs = todos.filter((m) => !fuera.has(m.id));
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
  return { nuevos, repetidos: todos.length - nuevos };
}

/**
 * Lo de "Casa" de una planilla propia es lo compartido que pagó esa persona, y ya está en Compartidos:
 * no es un gasto personal. Se guarda igual porque salió de su bolsillo (ver mesesDePlanillaPropia).
 */
const SIN_CASA_DE_PLANILLA = `NOT (fuente = 'planilla_propia' AND coalesce(categoria, '') = 'Casa')`;

/**
 * SQL ($1 = quien mira). La planilla vieja solo tiene lo compartido, así que en general no entra en el
 * dashboard: esos meses quedarían incompletos. Quien trajo su planilla propia sí los tiene completos, y
 * ahí lo compartido se toma con la misma regla que el saldo: hasta el corte, la vieja; después, la app.
 */
const COMPARTIDO_UNA_VEZ = `(CASE
  WHEN destino = 'compartido' AND periodo IN (SELECT p.periodo FROM movimientos p WHERE p.fuente = 'planilla_propia' AND p.de = $1)
    THEN fuente = 'planilla' OR fecha > coalesce((SELECT max(v.fecha) FROM movimientos v WHERE v.fuente = 'planilla'), '-infinity'::date)
  ELSE fuente <> 'planilla' END)`;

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

/**
 * Movimientos de los últimos 13 meses, para el dashboard de quien mira:
 * lo suyo más lo compartido, con "parteMia" contada desde su lado.
 */
export async function movimientosParaAnalisis(rol: Rol = "yo"): Promise<import("./analisis").FilaAnalisis[]> {
  const b = await db();
  const filas = await b.query<import("./analisis").FilaAnalisis>(`
    SELECT to_char(fecha, 'YYYY-MM-DD') AS fecha, periodo, fuente, tipo, descripcion,
      coalesce(lower(nota), comercio) AS comercio,
      (coalesce(monto_ars, 0) - ${SQL_LE_DEBEN})::float8 AS "montoArs", destino, categoria,
      (CASE WHEN $1 = 'pareja' AND destino = 'compartido' THEN 100 - parte_mia ELSE parte_mia END)::float8 AS "parteMia",
      cuota_total AS "cuotaTotal"
    FROM movimientos
    WHERE periodo >= to_char(now() - interval '13 months', 'YYYY-MM')
      AND (de = $1 OR destino = 'compartido')
      AND tipo <> 'pago_pareja'
      AND ${COMPARTIDO_UNA_VEZ} AND ${SIN_CASA_DE_PLANILLA}
    ORDER BY fecha`, [rol]);
  const grupos = await gruposDeCategorias();
  return filas.map((f) => ({ ...f, grupo: grupoDe(f.categoria, grupos) }));
}

type DatosCuotas = { filas: FilaCuota[]; ultimos: UltimoResumen[] };

/** parte_mia contada desde quien mira (en la base es la del titular). */
const PARTE_DE_QUIEN_MIRA = `(CASE WHEN $2 = 'pareja' AND destino = 'compartido' THEN 100 - parte_mia ELSE parte_mia END)::float8 AS "parteMia"`;

/**
 * Cuotas que ve esta persona: las suyas (de sus resúmenes y las que cargó a mano) y, aparte,
 * las compartidas que paga el otro. Lo personal del otro no sale nunca de la base.
 */
export async function cuotasPara(rol: Rol): Promise<{ propias: DatosCuotas; delOtro: DatosCuotas }> {
  const [propias, delOtro] = await Promise.all([cuotasDe(rol, rol), cuotasDe(rol === "yo" ? "pareja" : "yo", rol)]);
  return { propias, delOtro };
}

async function cuotasDe(duenio: Rol, mira: Rol): Promise<DatosCuotas> {
  const b = await db();
  const deQuien = duenio === mira ? "de = $1 AND $2 = $2" : "de = $1 AND destino = 'compartido'";
  const [filas, ultimos, cargadas] = await Promise.all([
    b.query<FilaCuota>(`
      SELECT id, fuente, periodo, to_char(fecha, 'YYYY-MM-DD') AS fecha, coalesce(nullif(nota, ''), descripcion) AS nombre,
        comercio, referencia, monto_ars::float8 AS "montoArs", cuota_actual AS actual, cuota_total AS total,
        tipo, destino, ${PARTE_DE_QUIEN_MIRA}
      FROM movimientos
      WHERE cuota_total > 1 AND fuente IN ('santander', 'macro') AND ${deQuien}
        AND tipo IN ('gasto', 'excluido') AND monto_ars > 0`, [duenio, mira]),
    b.query<UltimoResumen>(`
      SELECT fuente, max(periodo) AS periodo FROM movimientos
      WHERE fuente IN ('santander', 'macro') AND de = $1 GROUP BY fuente`, [duenio]),
    b.query<{ id: number; nombre: string; monto: number; proxima: number; total: number; periodo: string; destino: Destino; parteMia: number }>(`
      SELECT id, nombre, monto::float8 AS monto, proxima, total, periodo, destino, ${PARTE_DE_QUIEN_MIRA}
      FROM cuotas_cargadas WHERE ${deQuien}`, [duenio, mira]),
  ]);
  return {
    // una cargada a mano es como un resumen del mes anterior a la próxima que hay que pagar
    filas: [...filas, ...cargadas.map((c): FilaCuota => ({
      id: `cargada:${c.id}`, fuente: "manual", periodo: sumarMeses(c.periodo, -1), fecha: `${c.periodo}-01`, nombre: c.nombre,
      comercio: c.nombre, referencia: String(c.id), montoArs: c.monto, actual: c.proxima - 1, total: c.total,
      tipo: "gasto", destino: c.destino, parteMia: c.parteMia,
    }))],
    ultimos,
  };
}

export interface CuotaCargada {
  nombre: string;
  /** Lo que se paga cada mes. */
  monto: number;
  /** Número de la próxima cuota a pagar, y en qué mes. */
  proxima: number;
  periodo: string;
  total: number;
  compartida: boolean;
  categoria?: string | null;
}

export async function guardarCuotaCargada(rol: Rol, c: CuotaCargada, origen: string | null = null): Promise<void> {
  const b = await db();
  await b.query(
    `INSERT INTO cuotas_cargadas (de, nombre, monto, proxima, total, periodo, destino, parte_mia, categoria, origen) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [rol, c.nombre, c.monto, c.proxima, c.total, c.periodo, c.compartida ? "compartido" : "personal", c.compartida ? 50 : 100, c.categoria ?? null, origen],
  );
  await asentarCuotas(b, hoyAR()); // si la primera es de este mes, ya cuenta
}

/**
 * Solo la borra quien la cargó. Se van las cuotas desde este mes; las de meses anteriores ya fueron
 * gasto (y deuda) y quedan: la compra se acorta en vez de desaparecer.
 */
export async function quitarCuotaCargada(rol: Rol, id: number): Promise<boolean> {
  const b = await db();
  const mes = hoyAR().slice(0, 7);
  const [c] = await b.query<{ proxima: number; periodo: string }>(`SELECT proxima, periodo FROM cuotas_cargadas WHERE id = $1 AND de = $2`, [id, rol]);
  if (!c) return false;
  const numero = (p: string) => Number(p.slice(0, 4)) * 12 + Number(p.slice(5, 7));
  const pasadas = numero(mes) - numero(c.periodo);
  if (pasadas > 0) await b.query(`UPDATE cuotas_cargadas SET total = least(total, $2) WHERE id = $1`, [id, c.proxima - 1 + pasadas]);
  else await b.query(`DELETE FROM cuotas_cargadas WHERE id = $1`, [id]);
  await b.query(`DELETE FROM movimientos WHERE id LIKE $1 AND cuota_actual >= $2`, [`cuota:${id}:%`, c.proxima + Math.max(0, pasadas)]);
  return true;
}

// ─── Proyección: lo que cada uno corrige a mano ─────────────────────────────

export async function ajustesDeProyeccion(rol: Rol): Promise<Ajustes> {
  const b = await db();
  const [a] = await b.query<Ajustes>(
    `SELECT ingreso::float8 AS ingreso, gasto::float8 AS gasto, aguinaldo FROM proyeccion_ajustes WHERE de = $1`, [rol]);
  return a ?? { ingreso: null, gasto: null, aguinaldo: false };
}

export async function guardarAjustesDeProyeccion(rol: Rol, a: Ajustes): Promise<void> {
  const b = await db();
  await b.query(
    `INSERT INTO proyeccion_ajustes (de, ingreso, gasto, aguinaldo) VALUES ($1, $2, $3, $4)
     ON CONFLICT (de) DO UPDATE SET ingreso = EXCLUDED.ingreso, gasto = EXCLUDED.gasto, aguinaldo = EXCLUDED.aguinaldo`,
    [rol, a.ingreso, a.gasto, a.aguinaldo]);
}

// ─── Saldo con tu pareja ────────────────────────────────────────────────────

export async function filasDeSaldo(): Promise<FilaSaldo[]> {
  const b = await db();
  return b.query(`
    SELECT id, to_char(fecha, 'YYYY-MM-DD') AS fecha, fuente, tipo, descripcion, categoria, moneda,
      monto::float8 AS monto, coalesce(monto_ars, 0)::float8 AS "montoArs",
      pagado_por AS "pagadoPor", parte_mia::float8 AS "parteMia"
    FROM movimientos
    WHERE (destino = 'compartido' OR tipo = 'pago_pareja') AND tipo <> 'excluido'`);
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
         WHERE fuente = 'manual' AND tipo = 'pago_pareja' AND medio IS DISTINCT FROM 'efectivo' AND abs(monto_ars - $1) < 1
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

/** Reemplaza lo que vino de su planilla propia: se puede volver a subir sin duplicar. */
export async function reemplazarPlanillaPropia(rol: Rol, movs: MovimientoConfirmado[], pendientes: CuotaCargada[]): Promise<number> {
  const b = await db();
  await b.query(`DELETE FROM movimientos WHERE fuente = 'planilla_propia' AND de = $1`, [rol]);
  // los ids son el número de fila: si la planilla cambió, lo borrado antes puede ser hoy otra cosa
  await b.query(`DELETE FROM borrados WHERE id LIKE 'pp:' || $1 || ':%'`, [rol]);
  await b.query(`DELETE FROM movimientos m USING cuotas_cargadas c WHERE c.de = $1 AND c.origen = 'planilla' AND m.id LIKE 'cuota:' || c.id || ':%'`, [rol]);
  await b.query(`DELETE FROM cuotas_cargadas WHERE de = $1 AND origen = 'planilla'`, [rol]);
  const { nuevos } = await guardarMovimientos(movs);
  for (const p of pendientes) await guardarCuotaCargada(rol, p, "planilla");
  return nuevos;
}

export interface MesDePlanilla { periodo: string; entro: number; salio: number; /** lo que quedaba al cerrar el mes */ saldo: number }

/** El debe y haber de su planilla, mes a mes. Los pases entre sus cuentas mueven el saldo pero no son ingreso ni gasto. */
export async function mesesDePlanillaPropia(rol: Rol): Promise<MesDePlanilla[]> {
  const b = await db();
  return b.query(`
    SELECT periodo, coalesce(-sum(monto_ars) FILTER (WHERE monto_ars < 0 AND tipo <> 'transferencia_propia'), 0)::float8 AS entro,
      coalesce(sum(monto_ars) FILTER (WHERE monto_ars > 0 AND tipo <> 'transferencia_propia'), 0)::float8 AS salio,
      (-sum(sum(monto_ars)) OVER (ORDER BY periodo))::float8 AS saldo
    FROM movimientos WHERE fuente = 'planilla_propia' AND de = $1 GROUP BY periodo ORDER BY periodo`, [rol]);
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
  nota: string | null;
  /** de quién es (lo personal) o quién lo cargó/importó (lo compartido) */
  de: Rol;
}

/** Lo de cada uno y lo compartido; nunca lo personal del otro. */
export async function listarMovimientos(f: FiltroMovimientos, rol: Rol = "yo"): Promise<MovimientoListado[]> {
  const b = await db();
  const params: unknown[] = [rol];
  const cond = ["fuente <> 'planilla'", SIN_CASA_DE_PLANILLA, "(de = $1 OR destino = 'compartido')"];
  if (f.periodo) cond.push(`periodo = $${params.push(f.periodo)}`);
  if (f.texto) {
    const n = params.push(`%${f.texto}%`);
    cond.push(`(comercio ILIKE $${n} OR descripcion ILIKE $${n} OR nota ILIKE $${n})`);
  }
  if (f.destino) cond.push(`destino = $${params.push(f.destino)}`);
  if (f.soloSinCategoria) cond.push(`tipo IN ('gasto', 'reintegro') AND coalesce(categoria, 'Sin categoría') = 'Sin categoría'`);
  return b.query(`
    SELECT id, to_char(fecha, 'YYYY-MM-DD') AS fecha, periodo, fuente, tipo, descripcion, comercio, nota, moneda,
      monto::float8 AS monto, coalesce(monto_ars, 0)::float8 AS "montoArs", destino, categoria,
      pagado_por AS "pagadoPor", parte_mia::float8 AS "parteMia", de
    FROM movimientos WHERE ${cond.join(" AND ")}
    ORDER BY fecha DESC, id LIMIT 1000`, params);
}

export async function periodosCargados(rol: Rol = "yo"): Promise<string[]> {
  const b = await db();
  const filas = await b.query<{ periodo: string }>(
    `SELECT DISTINCT periodo FROM movimientos WHERE fuente <> 'planilla' AND (de = $1 OR destino = 'compartido') ORDER BY periodo DESC`,
    [rol],
  );
  return filas.map((f) => f.periodo);
}

export interface CambioMovimiento {
  destino?: Destino;
  categoria?: string;
  parteMia?: number;
  pagadoPor?: "yo" | "pareja";
  /** Nombre propio del gasto; "" lo borra. */
  nota?: string;
  /** false: que no cuente (viaje con amigos, etc.); true: volver a contarlo. */
  cuenta?: boolean;
}

export async function actualizarMovimiento(id: string, c: CambioMovimiento): Promise<void> {
  const b = await db();
  const sets: string[] = [];
  const params: unknown[] = [id];
  if (c.destino) sets.push(`destino = $${params.push(c.destino)}`);
  if (c.categoria) sets.push(`categoria = $${params.push(c.categoria)}`);
  if (c.parteMia !== undefined) sets.push(`parte_mia = $${params.push(c.parteMia)}`);
  if (c.pagadoPor) sets.push(`pagado_por = $${params.push(c.pagadoPor)}`);
  if (c.nota !== undefined) sets.push(`nota = $${params.push(c.nota.trim() || null)}`);
  // en un UPDATE todos los lados derechos ven la fila de antes
  if (c.cuenta === false) {
    sets.push(`tipo = CASE WHEN tipo IN ('gasto', 'reintegro', 'impuesto') THEN 'excluido' ELSE tipo END`);
    sets.push(`tipo_antes = CASE WHEN tipo IN ('gasto', 'reintegro', 'impuesto') THEN tipo ELSE tipo_antes END`);
  }
  if (c.cuenta === true) {
    sets.push(`tipo = CASE WHEN tipo = 'excluido' THEN coalesce(tipo_antes, 'gasto') ELSE tipo END`, `tipo_antes = NULL`);
  }
  if (!sets.length) return;
  await b.query(`UPDATE movimientos SET ${sets.join(", ")} WHERE id = $1`, params);
}

/**
 * Cambia la fecha (y el mes al que se imputa) de algo cargado a mano; la de un resumen no se toca.
 * Lo compartido y la plata entre ustedes la corrige cualquiera de los dos; lo personal, solo su dueño.
 */
export async function cambiarFechaManual(rol: Rol, id: string, fecha: string): Promise<boolean> {
  const b = await db();
  const filas = await b.query(
    `UPDATE movimientos SET fecha = $3::date, periodo = left($3::text, 7)
     WHERE id = $1 AND fuente = 'manual' AND (destino = 'compartido' OR tipo = 'pago_pareja' OR de = $2) RETURNING id`,
    [id, rol, fecha],
  );
  return filas.length > 0;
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
    `UPDATE reglas SET patron = $2, coincidencia = $3, fuente = $4, destino = $5, categoria = $6, origen = $7, nombre = $8 WHERE id = $1`,
    [id, r.patron, r.coincidencia, r.fuente, r.destino, r.categoria, r.origen, r.nombre?.trim() || null],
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
    `fuente NOT IN ('planilla', 'planilla_propia', 'manual')`,
  ];
  let sets = `categoria = coalesce($2, categoria)`;
  // el nombre de la regla no pisa uno puesto a mano
  if (r.nombre?.trim()) sets += `, nota = coalesce(nota, $${params.push(r.nombre.trim())})`;
  if (r.destino !== "preguntar" && r.destino !== "libre") {
    const n = params.push(r.destino);
    sets += `, parte_mia = CASE WHEN destino IS DISTINCT FROM $${n} THEN (CASE WHEN $${n} = 'compartido' THEN 50 ELSE 100 END) ELSE parte_mia END, destino = $${n}`;
  }
  if (r.fuente) cond.push(`fuente = $${params.push(r.fuente)}`);
  const filas = await b.query(`UPDATE movimientos SET ${sets} WHERE ${cond.join(" AND ")} RETURNING id`, params);
  return filas.length;
}

/** Gastos que quedaron sin categoría (por ejemplo, guardados de apuro): para clasificarlos después. */
export async function contarSinCategoria(rol: Rol = "yo"): Promise<number> {
  const b = await db();
  const [{ n }] = await b.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM movimientos
     WHERE tipo IN ('gasto', 'reintegro') AND fuente <> 'planilla' AND coalesce(categoria, 'Sin categoría') = 'Sin categoría'
       AND (de = $1 OR destino = 'compartido')`,
    [rol],
  );
  return n;
}

export async function comercioYDestino(id: string): Promise<{ comercio: string; destino: Destino | null } | null> {
  const b = await db();
  const [f] = await b.query<{ comercio: string; destino: Destino | null }>(`SELECT comercio, destino FROM movimientos WHERE id = $1`, [id]);
  return f ?? null;
}

// ─── Vistas por persona ─────────────────────────────────────────────────────

export interface GastoPersonal {
  id: string;
  fecha: string;
  fuente: Fuente;
  tipo: TipoMovimiento;
  descripcion: string;
  comercio: string;
  categoria: string | null;
  destino: Destino | null;
  nota: string | null;
  referencia: string | null;
  /** lo que te toca: el total en lo personal (menos lo que te deben), tu parte en lo compartido */
  monto: number;
  total: number;
  /** lo que otros te deben de este gasto (pagaste por ellos) */
  leDeben: number;
  editable: boolean;
}

/**
 * Tus gastos de un mes (y, si querés, tu parte de lo compartido). Nunca los personales del otro.
 * Con `sacados`, en cambio, los que marcaste para que no cuenten.
 */
export async function gastosPersonales(rol: Rol, periodo: string, conCompartidos: boolean, sacados = false): Promise<GastoPersonal[]> {
  const b = await db();
  return b.query(`
    SELECT id, to_char(fecha, 'YYYY-MM-DD') AS fecha, fuente, tipo, descripcion, comercio, categoria, destino, nota, referencia,
      (coalesce(monto_ars, 0) * CASE WHEN destino = 'compartido'
        THEN (CASE WHEN $1 = 'pareja' THEN 100 - parte_mia ELSE parte_mia END) / 100.0 ELSE 1 END - ${SQL_LE_DEBEN})::float8 AS monto,
      coalesce(monto_ars, 0)::float8 AS total, ${SQL_LE_DEBEN}::float8 AS "leDeben",
      (fuente <> 'planilla') AS editable
    FROM movimientos
    WHERE periodo = $2 AND ${COMPARTIDO_UNA_VEZ} AND ${SIN_CASA_DE_PLANILLA}
      AND (CASE WHEN $4 THEN tipo = 'excluido' ELSE tipo IN ('gasto', 'reintegro', 'impuesto') END)
      AND ((destino IS DISTINCT FROM 'compartido' AND de = $1) OR (($3 OR $4) AND destino = 'compartido'))
    ORDER BY fecha DESC, id`, [rol, periodo, conCompartidos, sacados]);
}

/**
 * De lo compartido de un mes: cuánto puso esta persona (los gastos que pagó, enteros) y cuánto le tocaba.
 * Misma regla que el saldo y que Compartidos: hasta el corte vale la planilla vieja; después, la app.
 */
export async function puestoEnCompartidos(rol: Rol, periodo: string): Promise<{ puso: number; leTocaba: number }> {
  const b = await db();
  const [r] = await b.query<{ puso: number; leTocaba: number }>(`
    SELECT coalesce(sum(monto_ars) FILTER (WHERE pagado_por = $1), 0)::float8 AS puso,
      coalesce(sum(monto_ars * (CASE WHEN $1 = 'pareja' THEN 100 - parte_mia ELSE parte_mia END) / 100.0), 0)::float8 AS "leTocaba"
    FROM movimientos
    WHERE periodo = $2 AND destino = 'compartido' AND tipo NOT IN ('excluido', 'pago_pareja')
      AND (fuente = 'planilla' OR fecha > coalesce((SELECT max(v.fecha) FROM movimientos v WHERE v.fuente = 'planilla'), '-infinity'::date))`, [rol, periodo]);
  return r;
}

/** Meses con algo para mostrar a esta persona, del más nuevo al más viejo. */
export async function periodosDe(rol: Rol, alcance: "personal" | "compartido"): Promise<string[]> {
  const b = await db();
  const cond = alcance === "personal"
    ? `de = $1 AND destino IS DISTINCT FROM 'compartido' AND fuente <> 'planilla' AND ${SIN_CASA_DE_PLANILLA} AND tipo IN ('gasto', 'reintegro', 'impuesto')`
    : `(destino = 'compartido' OR tipo = 'pago_pareja') AND tipo <> 'excluido' AND $1 = $1`;
  const filas = await b.query<{ periodo: string }>(`SELECT DISTINCT periodo FROM movimientos WHERE ${cond} ORDER BY periodo DESC`, [rol]);
  return filas.map((f) => f.periodo);
}

/** Historial compartido de un mes (incluye la planilla vieja), del más nuevo al más viejo. */
export async function historialCompartido(periodo: string): Promise<FilaSaldo[]> {
  const b = await db();
  return b.query(`
    SELECT id, to_char(fecha, 'YYYY-MM-DD') AS fecha, fuente, tipo, descripcion, comercio, nota, referencia, categoria, moneda,
      monto::float8 AS monto, coalesce(monto_ars, 0)::float8 AS "montoArs",
      pagado_por AS "pagadoPor", parte_mia::float8 AS "parteMia"
    FROM movimientos
    WHERE periodo = $1 AND (destino = 'compartido' OR tipo = 'pago_pareja') AND tipo <> 'excluido'
    ORDER BY fecha DESC, id DESC`, [periodo]);
}

/**
 * Borra un movimiento, cargado a mano o importado, y lo deja en la papelera. Lo compartido lo puede
 * borrar cualquiera de los dos; lo personal, solo su dueño. Todo en una sentencia: o pasa entero o nada.
 */
export async function borrarMovimiento(rol: Rol, id: string): Promise<boolean> {
  const b = await db();
  const filas = await b.query(
    `WITH quitado AS (
       DELETE FROM movimientos WHERE id = $1 AND (destino = 'compartido' OR tipo = 'pago_pareja' OR de = $2) RETURNING *
     )
     INSERT INTO borrados (id, datos, deudas, borrado_por)
     SELECT q.id, to_jsonb(q), coalesce((SELECT jsonb_agg(to_jsonb(d) ORDER BY d.id) FROM deudas d WHERE d.movimiento_id = q.id), '[]'), $2
     FROM quitado q
     ON CONFLICT (id) DO UPDATE SET datos = EXCLUDED.datos, deudas = EXCLUDED.deudas, borrado_por = EXCLUDED.borrado_por, borrado_en = now()
     RETURNING id`,
    [id, rol],
  );
  return filas.length > 0;
}

/** Quién ve algo de la papelera: igual que cuando estaba guardado. */
const BORRADO_VISIBLE = `(datos->>'destino' = 'compartido' OR datos->>'tipo' = 'pago_pareja' OR datos->>'de' = $1)`;

export interface Borrado {
  id: string;
  fecha: string;
  nombre: string;
  montoArs: number;
  compartido: boolean;
  borradoPor: Rol;
  borradoEl: string;
}

/** Lo último que se borró, de lo más nuevo a lo más viejo. */
export async function listarBorrados(rol: Rol): Promise<Borrado[]> {
  const b = await db();
  return b.query(`
    SELECT id, datos->>'fecha' AS fecha, coalesce(nullif(datos->>'nota', ''), datos->>'descripcion') AS nombre,
      coalesce((datos->>'monto_ars')::float8, 0) AS "montoArs", coalesce(datos->>'destino' = 'compartido', false) AS compartido,
      borrado_por AS "borradoPor", to_char(borrado_en - interval '3 hours', 'YYYY-MM-DD') AS "borradoEl"
    FROM borrados WHERE ${BORRADO_VISIBLE} ORDER BY borrado_en DESC LIMIT 50`, [rol]);
}

/** Lo devuelve como estaba, con lo que te debían. */
export async function recuperarBorrado(rol: Rol, id: string): Promise<boolean> {
  const b = await db();
  const filas = await b.query(
    `WITH r AS (DELETE FROM borrados WHERE id = $2 AND ${BORRADO_VISIBLE} RETURNING datos, deudas),
     m AS (
       INSERT INTO movimientos SELECT (jsonb_populate_record(NULL::movimientos, r.datos)).* FROM r
       ON CONFLICT (id) DO NOTHING RETURNING id
     ),
     d AS (
       INSERT INTO deudas (movimiento_id, de, quien, monto, cobrada_el, cobro_id, medio)
       SELECT m.id, x.de, x.quien, x.monto, x.cobrada_el, (SELECT c.id FROM movimientos c WHERE c.id = x.cobro_id), x.medio
       FROM m, r, jsonb_populate_recordset(NULL::deudas, r.deudas) x
     )
     SELECT id FROM m`,
    [rol, id],
  );
  return filas.length > 0;
}

export async function idsBorrados(ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const b = await db();
  return new Set((await b.query<{ id: string }>(`SELECT id FROM borrados WHERE id = ANY($1::text[])`, [ids])).map((f) => f.id));
}

/** ¿Puede esta persona tocar este movimiento? Lo suyo y lo compartido, nunca lo personal del otro. */
export async function puedeEditar(rol: Rol, id: string): Promise<boolean> {
  const b = await db();
  const [f] = await b.query<{ ok: boolean }>(
    `SELECT (de = $2 OR destino = 'compartido') AS ok
     FROM movimientos WHERE id = $1`,
    [id, rol],
  );
  return Boolean(f?.ok);
}

/**
 * Gastos e ingresos importados que ya estaban cargados a mano (mismo monto, hasta 7 días de diferencia):
 * si cargaron el gasto en la app y después llega el resumen de la tarjeta, no se duplica.
 * Cuenta lo personal de quien sube y lo compartido que pagó esa persona, lo haya cargado quien lo haya cargado.
 * También un pago de tarjeta anotado en el Haber. Lo que se pagó en efectivo no puede estar en un resumen.
 */
export async function yaCargadosAMano(rol: Rol, movs: { id: string; fecha: string; montoArs: number | null }[]): Promise<Set<string>> {
  if (!movs.length) return new Set();
  const b = await db();
  const manuales = await b.query<{ fecha: string; monto: number }>(
    `SELECT to_char(fecha, 'YYYY-MM-DD') AS fecha, monto_ars::float8 AS monto FROM movimientos
     WHERE fuente IN ('manual', 'planilla_propia') AND (tipo IN ('gasto', 'ingreso') OR (tipo = 'transferencia_propia' AND medio_a = 'credito'))
       AND medio IS DISTINCT FROM 'efectivo' AND id NOT LIKE 'cuota:%' AND fecha >= $1::date - 10
       AND ((destino = 'compartido' AND pagado_por = $2) OR (destino IS DISTINCT FROM 'compartido' AND de = $2))`,
    [movs.reduce((m, x) => (x.fecha < m ? x.fecha : m), movs[0].fecha), rol],
  );
  return emparejar(movs, manuales, 7);
}

/**
 * Una transferencia entre ustedes aparece en el Mercado Pago de los dos. Si ya entró por el resumen
 * del otro (mismo monto contado desde el titular, hasta 3 días), no se vuelve a guardar.
 * `movs` va con el signo del titular (ver alLadoDelTitular).
 */
export async function transferenciasDelOtroResumen(rol: Rol, movs: { id: string; fecha: string; montoArs: number | null }[]): Promise<Set<string>> {
  if (!movs.length) return new Set();
  const b = await db();
  const otras = await b.query<{ fecha: string; monto: number }>(
    `SELECT to_char(fecha, 'YYYY-MM-DD') AS fecha, monto_ars::float8 AS monto FROM movimientos
     WHERE tipo = 'pago_pareja' AND fuente NOT IN ('manual', 'planilla') AND fecha >= $1::date - 5
       AND (id LIKE 'p:%') = ($2 = 'yo')`,
    [movs.reduce((m, x) => (x.fecha < m ? x.fecha : m), movs[0].fecha), rol],
  );
  return emparejar(movs, otras, 3);
}

/** Cada movimiento nuevo se empareja con a lo sumo uno guardado (mismo monto ±1, fechas cercanas). */
function emparejar(movs: { id: string; fecha: string; montoArs: number | null }[], guardados: { fecha: string; monto: number }[], dias: number): Set<string> {
  const distancia = (a: string, c: string) => Math.abs(Date.parse(a) - Date.parse(c)) / 86_400_000;
  const usados = new Set<number>();
  const res = new Set<string>();
  for (const m of movs) {
    if (m.montoArs === null) continue;
    const i = guardados.findIndex((x, n) => !usados.has(n) && Math.abs(x.monto - m.montoArs!) < 1 && distancia(x.fecha, m.fecha) <= dias);
    if (i >= 0) { usados.add(i); res.add(m.id); }
  }
  return res;
}
