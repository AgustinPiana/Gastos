export type Fuente = "mercadopago" | "santander" | "macro" | "manual" | "planilla" | "planilla_propia";

export const NOMBRES_FUENTE: Record<Fuente, string> = {
  mercadopago: "Mercado Pago",
  santander: "Santander",
  macro: "Macro",
  manual: "Cargado a mano",
  planilla: "Planilla vieja",
  planilla_propia: "Tu planilla",
};

/**
 * Qué es el movimiento. Solo "gasto", "reintegro" e "impuesto" cuentan como gasto;
 * el resto se muestra en la validación pero queda afuera de los totales.
 */
export type TipoMovimiento =
  | "gasto"
  | "reintegro" // devolución: monto negativo
  | "impuesto" // sellos, percepciones, intereses, IVA del resumen
  | "transferencia_propia" // entre mis cuentas, incluye el pago de tarjetas
  | "pago_pareja" // transferencias con la pareja: saldan lo compartido, no son gasto
  | "ingreso" // rendimientos, transferencias recibidas, ingresos de dinero
  | "ahorro" // reservas y compra/venta de dólares
  | "excluido"; // un gasto que no cuenta (ni tuyo ni compartido: un viaje con amigos); se puede volver a contar

export type Moneda = "ARS" | "USD";

export interface Movimiento {
  /** Identificador estable: el mismo movimiento subido dos veces da el mismo id. */
  id: string;
  fuente: Fuente;
  /** Fecha del movimiento, AAAA-MM-DD. */
  fecha: string;
  /** Mes al que se imputa, AAAA-MM: el del vencimiento en tarjetas, el de la fecha en Mercado Pago. */
  periodo: string;
  /** Texto tal como viene en el archivo. */
  descripcion: string;
  /** Descripción normalizada (minúsculas, sin prefijos de procesadores) para las reglas. */
  comercio: string;
  /** Positivo = salida de plata. Negativo = entra (reintegro, ingreso, retiro de reserva). */
  monto: number;
  moneda: Moneda;
  /** Monto en pesos. En USD se completa al convertir (ver cambio.ts). */
  montoArs: number | null;
  /** Tipo de cambio usado para USD, y si es estimado o el real del pago. */
  cambio?: { tc: number; estimado: boolean };
  cuota: { actual: number; total: number } | null;
  tipo: TipoMovimiento;
  /** Comprobante o número de operación del archivo, si lo hay. */
  referencia: string | null;
  archivo: string;
}

/** Datos del resumen de tarjeta que sirven para controles y para convertir dólares. */
export interface DatosResumen {
  cierre: string;
  vencimiento: string;
  /** "Su pago en pesos … tcNNNN": tipo de cambio con que se pagaron los USD del resumen anterior. */
  tcPagoAnterior: number | null;
  /** Base en pesos de la percepción RG 5617, si la hay: sirve para estimar el TC. */
  basePercepcionUsd: number | null;
  totalAPagarArs: number;
  totalAPagarUsd: number;
}

export interface ResultadoParser {
  /** null si no se reconoció el archivo. */
  fuente: Fuente | null;
  archivo: string;
  movimientos: Movimiento[];
  resumen: DatosResumen | null;
  /** Controles que dieron bien, para mostrar en la validación. */
  controles: string[];
  /** Algo no cuadró o no se reconoció: hay que mirarlo. */
  advertencias: string[];
}

export const TIPOS_QUE_SON_GASTO: TipoMovimiento[] = ["gasto", "reintegro", "impuesto"];
