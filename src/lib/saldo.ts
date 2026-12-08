import type { Fuente, Moneda, TipoMovimiento } from "./tipos";

/**
 * Saldo con tu pareja. Positivo = te debe; negativo = le debés.
 *
 * - Gasto compartido que pagaste vos: te debe su parte  → + monto × (100 − tu parte) / 100
 * - Gasto compartido que pagó ella:   le debés tu parte  → − monto × tu parte / 100
 * - Plata que se pasaron (pago_pareja): el monto con signo (positivo = le mandaste vos).
 *
 * La planilla vieja es el saldo inicial: todo lo anterior a su última fecha (el corte) ya está
 * contado ahí, así que de la app solo se suma lo posterior. Así no se cuenta nada dos veces.
 */
export interface FilaSaldo {
  id: string;
  fecha: string;
  fuente: Fuente;
  tipo: TipoMovimiento;
  descripcion: string;
  /** solo en el historial */
  comercio?: string;
  nota?: string | null;
  referencia?: string | null;
  categoria: string | null;
  moneda: Moneda;
  monto: number;
  montoArs: number;
  pagadoPor: "yo" | "pareja";
  parteMia: number;
}

export function aporte(f: FilaSaldo): number {
  if (f.tipo === "pago_pareja") return f.moneda === "USD" ? 0 : f.montoArs;
  return f.pagadoPor === "yo" ? (f.montoArs * (100 - f.parteMia)) / 100 : -(f.montoArs * f.parteMia) / 100;
}

export interface Saldo {
  /** positivo: tu pareja te debe */
  ars: number;
  usd: number;
  /** última fecha de la planilla vieja; null si no se importó */
  corte: string | null;
  /** lo que suma desde el corte, del más nuevo al más viejo */
  detalle: (FilaSaldo & { aporte: number })[];
  /** lo que viene de la planilla */
  inicial: number;
}

export function calcularSaldo(filas: FilaSaldo[]): Saldo {
  const planilla = filas.filter((f) => f.fuente === "planilla");
  const corte = planilla.length ? planilla.reduce((m, f) => (f.fecha > m ? f.fecha : m), "") : null;
  const cuentan = filas.filter((f) => f.fuente === "planilla" || corte === null || f.fecha > corte);
  const usd = cuentan.filter((f) => f.tipo === "pago_pareja" && f.moneda === "USD").reduce((s, f) => s + f.monto, 0);
  const inicial = planilla.reduce((s, f) => s + aporte(f), 0);
  const detalle = cuentan
    .filter((f) => f.fuente !== "planilla")
    .map((f) => ({ ...f, aporte: aporte(f) }))
    .filter((f) => Math.abs(f.aporte) > 0.004)
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  const ars = inicial + detalle.reduce((s, f) => s + f.aporte, 0);
  return { ars: Math.round(ars * 100) / 100, usd, corte, detalle, inicial };
}
