import type { Rol } from "./acceso";
import { esCategoria, SIN_CATEGORIA } from "./categorias";
import { sumarMeses } from "./cuotas";
import { DEVOLUCION, PRESTAMO } from "./ingresos";
import { normalizarComercio, pesos, redondear } from "./formato";
import type { CuotaCargada, MovimientoConfirmado } from "./repositorio";
import type { TipoMovimiento } from "./tipos";
import { leerPrimeraHoja, type Celda } from "./xlsx";

/**
 * La planilla "debe / haber" de una persona (día, mes, categoría, descripción, ingreso, egreso, estado).
 *
 * - Lleva la cuenta de la plata: todo ingreso o egreso sin estado mueve el saldo.
 * - Con estado es una compra con crédito anotada para acordarse: "pagado" ya figura otra vez, con
 *   categoría, el día que la pagó (no se vuelve a contar); "pendiente" es lo que todavía debe.
 * - La cuenta de Compartidos no se toca. Lo de "Casa" ya está ahí: se guarda para que cierre el saldo
 *   de la planilla, pero no aparece ni suma como gasto personal (SIN_CASA_DE_PLANILLA en repositorio.ts).
 */

export const PREFIJO = "pp:";

const CATEGORIA: Record<string, string> = { "imprevistos / otros": "Otros", celular: "Tuenti", mascota: "Gatos" };

export interface PlanillaPropia {
  movimientos: MovimientoConfirmado[];
  pendientes: (CuotaCargada & { veces: number })[];
  anio: number;
  desde: string;
  hasta: string;
  entro: number;
  salio: number;
  /** Lo que dice la planilla que le queda, entre todas sus cuentas. */
  saldo: number;
  debe: number;
  /** compras con crédito ya pagadas: figuran dos veces y se cuenta una */
  repetidas: { cantidad: number; monto: number };
  /** filas que no se pudieron usar (anotaciones en dólares, sin monto) */
  sinMonto: string[];
}

interface Fila { n: number; fecha: string; categoria: string | null; nombre: string; entra: number; sale: number; neto: number; estado: string }

/**
 * "Transferencia Agus", "prestó Agus": plata que le pasó el titular, por lo compartido. No es un ingreso.
 * Tampoco un pago entre ellos (pago_pareja): la cuenta de Compartidos ya está al día y no se toca.
 */
const DEL_OTRO = /^(transf|presto).*\bagus/;

const sinAcentos = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const CUOTA = /\(?\s*(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\s*\)?/;
/** "crédito MP - Bici (2/3)" → "bici" */
const compra = (nombre: string) => sinAcentos(nombre).replace(/^credito(\s+mp)?\s*-?\s*/, "").replace(CUOTA, "").trim();

export function leerPlanillaPropia(bytes: Uint8Array, rol: Rol, anio: number): PlanillaPropia {
  const hoja = leerPrimeraHoja(bytes);
  const i = hoja.findIndex((f) => sinAcentos(String(f.celdas.A ?? "")) === "dia" && sinAcentos(String(f.celdas.F ?? "")) === "egreso");
  if (i < 0) throw new Error("No encontré la fila con «día, mes, categoría, descripción, ingreso, egreso, estado».");

  const filas: Fila[] = [];
  const sinMonto: string[] = [];
  const cuerpo = hoja.slice(i + 1);
  const mesDe = (c?: Celda) => (typeof c === "number" && Number.isInteger(c) && c >= 1 && c <= 12 ? c : null);
  let mes = 1;
  let dia = 1;
  for (const [k, { fila: n, celdas: c }] of cuerpo.entries()) {
    const num = (x: Celda | undefined, col: string) => {
      if (x === undefined || x === null || x === "") return 0;
      if (typeof x !== "number" || !Number.isFinite(x)) throw new Error(`Fila ${n}: «${x}» en ${col} no es un número.`);
      return x;
    };
    const nombre = String(c.D ?? "").trim();
    const entra = num(c.E, "ingreso");
    const sale = num(c.F, "egreso");
    // las filas sin fecha son del mismo día que la de arriba; un mes que retrocede en una sola fila es un error de tipeo
    let m = mesDe(c.B);
    if (m !== null && m < mes) m = null;
    if (m !== null && m > mes) {
      const siguen = cuerpo.slice(k + 1, k + 8).map((f) => mesDe(f.celdas.B)).filter((x) => x !== null);
      if (siguen.filter((x) => x < m!).length > siguen.length / 2) m = null;
    }
    if (m !== null && m !== mes) { mes = m; dia = 1; }
    if (typeof c.A === "number" && c.A >= 1 && c.A <= 31) dia = Math.min(c.A, new Date(Date.UTC(anio, mes, 0)).getUTCDate());
    if (!entra && !sale) {
      const nota = typeof c.A === "string" ? c.A.trim() : nombre;
      if (nota) sinMonto.push(nota);
      continue;
    }
    filas.push({
      n, fecha: `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`,
      categoria: c.C ? String(c.C).trim() : null, nombre: nombre || (entra ? "Ingreso" : "Gasto"),
      entra, sale, neto: redondear(entra - sale), estado: sinAcentos(String(c.G ?? "")),
    });
  }
  const raro = filas.find((f) => !["", "pagado", "pendiente"].includes(f.estado));
  if (raro) throw new Error(`Fila ${raro.n}: no sé qué es el estado «${raro.estado}».`);

  const cuentan = filas.filter((f) => !f.estado);
  if (!cuentan.length) throw new Error("La planilla no tiene movimientos.");
  const pases = entreCuentas(cuentan);
  const movimientos = cuentan.filter((f) => f.neto !== 0).map((f) => movimiento(f, rol, pases.has(f.n)));

  const pagadas = filas.filter((f) => f.estado === "pagado");
  const siguiente = sumarMeses(cuentan.reduce((m, f) => (f.fecha > m ? f.fecha : m), "").slice(0, 7), 1);
  const pendientes = armarPendientes(filas.filter((f) => f.estado === "pendiente"), cuentan, siguiente);
  const suma = (xs: number[]) => redondear(xs.reduce((s, x) => s + x, 0));
  const saldo = suma(cuentan.map((f) => f.neto));
  // control: lo que se va a guardar tiene que dar lo mismo que la planilla
  if (Math.abs(saldo + suma(movimientos.map((m) => m.monto))) > 0.01) throw new Error("La suma no coincide con la planilla.");
  const reales = movimientos.filter((m) => m.tipo !== "transferencia_propia");
  return {
    movimientos, pendientes, anio, saldo, sinMonto,
    desde: movimientos[0].fecha, hasta: movimientos.at(-1)!.fecha,
    entro: -suma(reales.filter((m) => m.monto < 0).map((m) => m.monto)), salio: suma(reales.filter((m) => m.monto > 0).map((m) => m.monto)),
    debe: suma(pendientes.map((p) => p.monto * p.veces)),
    repetidas: { cantidad: pagadas.length, monto: suma(pagadas.map((f) => f.sale)) },
  };
}

/** "Extracción 10.000" y al lado "efectivo 10.000": la misma plata, que cambió de lugar. También el saldo con que arranca. */
function entreCuentas(filas: Fila[]): Set<number> {
  const res = new Set<number>();
  const simple = (f: Fila) => !f.categoria && !res.has(f.n) && !(f.entra && f.sale);
  filas.forEach((f, i) => {
    if (/^(haber (en|banco)|centavos en banco)/.test(sinAcentos(f.nombre))) { res.add(f.n); return; }
    if (!simple(f) || !f.sale) return;
    const par = [1, -1, 2, -2, 3, -3].map((d) => filas[i + d]).find((x) => x && simple(x) && x.entra && Math.abs(x.entra - f.sale) <= 20);
    if (par) { res.add(f.n); res.add(par.n); }
  });
  return res;
}

function movimiento(f: Fila, rol: Rol, pase: boolean): MovimientoConfirmado {
  const nombre = sinAcentos(f.nombre);
  const hoja = f.categoria ? CATEGORIA[sinAcentos(f.categoria)] ?? f.categoria : null;
  const monto = redondear(-f.neto);
  let tipo: TipoMovimiento = monto > 0 ? "gasto" : "ingreso";
  if (pase) tipo = "transferencia_propia";
  else if (hoja === "Ahorro" || /reserva|retiro ahorro/.test(nombre)) tipo = "ahorro";
  const categoria = tipo === "gasto" ? (hoja && esCategoria(hoja) ? hoja : SIN_CATEGORIA)
    : tipo !== "ingreso" ? null
    : DEL_OTRO.test(nombre) ? DEVOLUCION
    : nombre.startsWith("mercado credito") ? PRESTAMO
    : nombre.startsWith("rendimientos") ? "Rendimientos"
    : -monto >= 300_000 ? null // puede ser un sueldo: lo elige ella en Ingresos
    : "Otros ingresos";
  const c = nombre.startsWith("credito") ? f.nombre.match(CUOTA) : null;
  return {
    id: `${PREFIJO}${rol}:${f.n}`, fuente: "planilla_propia", fecha: f.fecha, periodo: f.fecha.slice(0, 7),
    descripcion: f.nombre, comercio: normalizarComercio(f.nombre) || nombre, monto, moneda: "ARS", montoArs: monto,
    cuota: c ? { actual: Number(c[1]), total: Number(c[2]) } : null, tipo, referencia: null, archivo: `planilla, fila ${f.n}`,
    destino: tipo === "gasto" ? "personal" : null, categoria, pagadoPor: rol, parteMia: 100, de: rol,
    nota: null,
  };
}

/** Lo pendiente, como compras en cuotas: la primera se paga el mes que viene y las demás, una por mes. */
function armarPendientes(filas: Fila[], cuentan: Fila[], periodo: string): PlanillaPropia["pendientes"] {
  const grupos = new Map<string, Fila[]>();
  for (const f of filas) {
    const c = f.nombre.match(CUOTA);
    const k = c ? `${compra(f.nombre)}|${c[2]}|${f.sale}` : `#${f.n}`;
    grupos.set(k, [...(grupos.get(k) ?? []), f]);
  }
  return [...grupos.values()].map((g) => {
    const c = g[0].nombre.match(CUOTA);
    const igual = cuentan.findLast((f) => f.categoria && compra(f.nombre) === compra(g[0].nombre));
    const hoja = igual?.categoria ? CATEGORIA[sinAcentos(igual.categoria)] ?? igual.categoria : null;
    const proxima = c ? Number(c[1]) : 1;
    const nombre = g[0].nombre.replace(/^cr[eé]dito(\s+MP)?\s*-?\s*/i, "").replace(CUOTA, "").trim();
    return {
      nombre: (nombre.charAt(0).toUpperCase() + nombre.slice(1)).slice(0, 60), monto: g[0].sale, proxima, total: proxima + g.length - 1 + (c ? Math.max(0, Number(c[2]) - proxima - g.length + 1) : 0),
      periodo, compartida: false, categoria: hoja && esCategoria(hoja) ? hoja : null, veces: g.length,
    };
  }).map((p) => {
    // si faltan anotar cuotas intermedias, mejor avisar que inventar deuda
    if (p.total - p.proxima + 1 !== p.veces) throw new Error(`«${p.nombre}»: hay ${p.veces} cuotas pendientes anotadas y deberían ser ${p.total - p.proxima + 1} (${pesos(p.monto)} cada una).`);
    return p;
  });
}
