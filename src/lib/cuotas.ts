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
export function proximasCuotas(filas: FilaCuota[], ultimos: { fuente: Fuente; periodo: string }[], hoy: string): ProximasCuotas {
  const ultimoDe = new Map(ultimos.map((u) => [u.fuente, u.periodo]));
  const compras = new Map<string, FilaCuota>();
  for (const f of filas) {
    const k = claveCompra(f);
    const previa = compras.get(k);
    if (!previa || f.actual > previa.actual) compras.set(k, f);
  }

  const porMes = new Map<string, CuotaFutura[]>();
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
      porMes.set(periodo, [...(porMes.get(periodo) ?? []), cuota]);
      faltan++;
      ultima = periodo;
    }
    if (faltan) enCuotas.push({ id: f.id, nombre: f.nombre, fuente: f.fuente, monto: f.montoArs, total: f.total, faltan, resta: f.montoArs * faltan, ultima });
  }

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
    compras: enCuotas.sort((a, b) => a.ultima.localeCompare(b.ultima) || b.resta - a.resta),
    total: meses.reduce((s, m) => s + m.total, 0),
    tuParte: meses.reduce((s, m) => s + m.tuParte, 0),
    resumenes: [...ultimos].sort((a, b) => a.fuente.localeCompare(b.fuente)),
  };
}
