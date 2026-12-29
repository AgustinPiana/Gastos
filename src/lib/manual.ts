import { randomUUID } from "node:crypto";
import type { Rol } from "./acceso";
import { normalizarComercio, parseMontoAR } from "./formato";
import type { Medio } from "./medios";
import type { MovimientoConfirmado } from "./repositorio";

/**
 * Movimientos cargados a mano. Todo se guarda desde el lado del titular
 * (pagado_por "yo" = titular, parte_mia = su porcentaje), así la cuenta es una sola;
 * cada vista la da vuelta para quien mira.
 */

export const hoyAR = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

export const otro = (rol: Rol): Rol => (rol === "yo" ? "pareja" : "yo");

export function nuevoManual(fecha: string, descripcion: string, monto: number, extra: Partial<MovimientoConfirmado>): MovimientoConfirmado {
  return {
    id: `manual:${randomUUID()}`, fuente: "manual", fecha, periodo: fecha.slice(0, 7), descripcion,
    comercio: normalizarComercio(descripcion), monto, moneda: "ARS", montoArs: monto, cuota: null,
    tipo: "gasto", referencia: null, archivo: "a mano", destino: null, categoria: null, pagadoPor: "yo", parteMia: 100, de: "yo",
    ...extra,
  };
}

/** Acepta "15.000,50", "15000,5", "15000.50" o "$ 15.000". NaN si no es un número. */
export function leerMonto(texto: string): number {
  const t = texto.replace(/\$|\s/g, "");
  if (/^-?\d+\.\d{1,2}$/.test(t)) return Number(t); // punto decimal
  return parseMontoAR(t);
}

export type Reparto = "mitad" | "mio" | "otro";

/** Gasto cargado por `rol`. Pagado por quien carga y todo suyo = gasto personal de esa persona. */
export function gastoManual(rol: Rol, d: {
  fecha: string; descripcion: string; monto: number; categoria: string;
  compartido: boolean; pagoYo: boolean; reparto: Reparto;
  /** con qué lo pagó quien lo carga; si pagó el otro, no se sabe */
  medio?: Medio | null;
}): MovimientoConfirmado {
  const pagador = d.pagoYo ? rol : otro(rol);
  if (!d.compartido || (d.pagoYo && d.reparto === "mio")) {
    return nuevoManual(d.fecha, d.descripcion, d.monto, { destino: "personal", categoria: d.categoria, pagadoPor: rol, parteMia: 100, de: rol, medio: d.medio });
  }
  // parte del titular
  const parteMia = d.reparto === "mitad" ? 50 : (d.reparto === "mio") === (rol === "yo") ? 100 : 0;
  return nuevoManual(d.fecha, d.descripcion, d.monto, { destino: "compartido", categoria: d.categoria, pagadoPor: pagador, parteMia, de: rol, medio: d.pagoYo ? d.medio : null });
}

export type Motivo = "prestamo" | "devolucion" | "transferencia";
export const MOTIVOS: Record<Motivo, string> = { prestamo: "Préstamo", devolucion: "Devolución", transferencia: "Transferencia" };

/**
 * Plata que se pasan entre ustedes. Se guarda con signo desde el titular:
 * positivo = el titular le pasó plata a su pareja (ella le debe más).
 */
export function plataManual(rol: Rol, d: { fecha: string; monto: number; motivo: Motivo; nota: string; diYo: boolean; medio?: Medio | null }): MovimientoConfirmado {
  const emisor = d.diYo ? rol : otro(rol);
  const signo = emisor === "yo" ? 1 : -1;
  const descripcion = d.nota ? `${MOTIVOS[d.motivo]}: ${d.nota}` : MOTIVOS[d.motivo];
  return nuevoManual(d.fecha, descripcion, signo * d.monto, { tipo: "pago_pareja", pagadoPor: emisor, parteMia: 100, de: rol, medio: d.medio });
}
