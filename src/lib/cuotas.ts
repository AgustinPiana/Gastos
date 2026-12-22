import type { Destino } from "./reglas";
import type { Fuente, TipoMovimiento } from "./tipos";

/**
 * Cuotas que se vienen: lo que ya compraste y todavía te van a cobrar en los próximos resúmenes.
 * Sale de las cuotas que traen las tarjetas ("2 de 3"): no hay que cargar nada.
 */
export interface FilaCuota {
  id: string;
  fuente: Fuente;
  /** Mes del resumen en el que vino esta cuota (el del vencimiento). */
  periodo: string;
  fecha: string;
  nombre: string;
  /** Texto original: el nombre se puede cambiar en una cuota y no en otra. */
  comercio: string;
  referencia: string | null;
  montoArs: number;
  actual: number;
  total: number;
  tipo: TipoMovimiento;
  destino: Destino | null;
  parteMia: number;
}

export interface CuotaFutura {
  /** Id de la última cuota cobrada: identifica la compra. */
  id: string;
  nombre: string;
  fuente: Fuente;
  numero: number;
  total: number;
  /** Lo que te va a cobrar la tarjeta. */
  monto: number;
  /** Lo que te toca a vos (menos, si es compartido; cero, si es un gasto que no cuenta). */
  tuParte: number;
  compartido: boolean;
  /** La paga la otra persona con su tarjeta: `monto` es solo tu parte. */
  deOtro?: boolean;
}

export interface MesCuotas {
  periodo: string;
  total: number;
  tuParte: number;
  cuotas: CuotaFutura[];
}

export interface CompraEnCuotas {
  id: string;
  nombre: string;
  fuente: Fuente;
  monto: number;
  total: number;
  /** Cuántas faltan desde el mes en curso. */
  faltan: number;
  resta: number;
  ultima: string;
  compartido: boolean;
  deOtro?: boolean;
}

export interface ProximasCuotas {
  /** Desde el mes en curso hasta el último con cuotas, sin saltear meses. */
  meses: MesCuotas[];
  compras: CompraEnCuotas[];
  total: number;
  tuParte: number;
  /** Último resumen cargado de cada tarjeta: de ahí sale la cuenta. */
  resumenes: { fuente: Fuente; periodo: string }[];
}

/** "2026-12" + 2 → "2027-02" */
export function sumarMeses(periodo: string, n: number): string {
  const meses = Number(periodo.slice(0, 4)) * 12 + Number(periodo.slice(5, 7)) - 1 + n;
  return `${Math.floor(meses / 12)}-${String((meses % 12) + 1).padStart(2, "0")}`;
}

/** La misma compra en resúmenes distintos: el comprobante y la cantidad de cuotas no cambian. */
const claveCompra = (f: FilaCuota) => `${f.fuente}|${f.referencia ?? f.comercio}|${f.total}|${f.referencia ? "" : Math.round(f.montoArs)}`;

/**
 * @param ultimos último resumen cargado de cada tarjeta (con o sin cuotas)
 * @param hoy mes en curso, AAAA-MM
 */
export function proximasCuotas(filas: FilaCuota[], ultimos: UltimoResumen[], hoy: string): ProximasCuotas {
  return armar(expandir(filas, ultimos, hoy), ultimos);
}

/**
 * Lo que ve cada persona: sus cuotas enteras, más su parte de las compartidas que paga el otro.
 * `delOtro` tiene que traer solo lo compartido, con parteMia contada desde quien mira.
 */
export function cuotasDeLosDos(
  propias: { filas: FilaCuota[]; ultimos: UltimoResumen[] },
  delOtro: { filas: FilaCuota[]; ultimos: UltimoResumen[] },
  hoy: string,
): ProximasCuotas {
  const mias = expandir(propias.filas, propias.ultimos, hoy);
  const suyas = expandir(delOtro.filas.filter((f) => f.destino === "compartido" && f.tipo === "gasto" && f.parteMia > 0), delOtro.ultimos, hoy);
  const parteDe = new Map(delOtro.filas.map((f) => [f.id, f.parteMia / 100]));
  return armar({
    cuotas: [...mias.cuotas, ...suyas.cuotas.map((x) => ({ ...x, cuota: { ...x.cuota, monto: x.cuota.tuParte, deOtro: true } }))],
    compras: [...mias.compras, ...suyas.compras.map((c) => ({ ...c, monto: c.monto * parteDe.get(c.id)!, resta: c.resta * parteDe.get(c.id)!, deOtro: true }))],
  }, propias.ultimos);
}

export type UltimoResumen = { fuente: Fuente; periodo: string };
interface Expandidas { cuotas: { periodo: string; cuota: CuotaFutura }[]; compras: CompraEnCuotas[] }

function expandir(filas: FilaCuota[], ultimos: UltimoResumen[], hoy: string): Expandidas {
  const ultimoDe = new Map(ultimos.map((u) => [u.fuente, u.periodo]));
  const compras = new Map<string, FilaCuota>();
  for (const f of filas) {
    const k = claveCompra(f);
    const previa = compras.get(k);
    if (!previa || f.actual > previa.actual) compras.set(k, f);
  }

  const cuotas: Expandidas["cuotas"] = [];
  const enCuotas: CompraEnCuotas[] = [];
  for (const [, f] of compras) {
    // Si ya hay un resumen posterior de esa tarjeta y la cuota no vino, la compra se canceló o se adelantó.
    if (f.periodo < (ultimoDe.get(f.fuente) ?? f.periodo)) continue;
    let faltan = 0;
    let ultima = "";
    for (let numero = f.actual + 1; numero <= f.total; numero++) {
      const periodo = sumarMeses(f.periodo, numero - f.actual);
      if (periodo < hoy) continue; // ya pasó: falta subir ese resumen
      const cuota: CuotaFutura = {
        id: f.id, nombre: f.nombre, fuente: f.fuente, numero, total: f.total, monto: f.montoArs,
        tuParte: f.tipo === "gasto" ? (f.montoArs * f.parteMia) / 100 : 0,
        compartido: f.destino === "compartido",
      };
      cuotas.push({ periodo, cuota });
      faltan++;
      ultima = periodo;
    }
    if (faltan) enCuotas.push({ id: f.id, nombre: f.nombre, fuente: f.fuente, monto: f.montoArs, total: f.total, faltan, resta: f.montoArs * faltan, ultima, compartido: f.destino === "compartido" });
  }
  return { cuotas, compras: enCuotas };
}

function armar({ cuotas: todas, compras }: Expandidas, ultimos: UltimoResumen[]): ProximasCuotas {
  const porMes = new Map<string, CuotaFutura[]>();
  for (const { periodo, cuota } of todas) porMes.set(periodo, [...(porMes.get(periodo) ?? []), cuota]);

  const conCuotas = [...porMes.keys()].sort();
  const meses: MesCuotas[] = [];
  if (conCuotas.length) {
    for (let p = conCuotas[0]; p <= conCuotas.at(-1)!; p = sumarMeses(p, 1)) {
      const cuotas = (porMes.get(p) ?? []).sort((a, b) => b.monto - a.monto);
      meses.push({ periodo: p, cuotas, total: cuotas.reduce((s, c) => s + c.monto, 0), tuParte: cuotas.reduce((s, c) => s + c.tuParte, 0) });
    }
  }
  return {
    meses,
    compras: [...compras].sort((a, b) => a.ultima.localeCompare(b.ultima) || b.resta - a.resta),
    total: meses.reduce((s, m) => s + m.total, 0),
    tuParte: meses.reduce((s, m) => s + m.tuParte, 0),
    resumenes: [...ultimos].sort((a, b) => a.fuente.localeCompare(b.fuente)),
  };
}
