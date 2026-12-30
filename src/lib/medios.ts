import type { Rol } from "./acceso";

/** Sin base de datos: lo usan también los componentes del navegador. */

/** Con qué se pagó (o dónde entró). "credito" es deuda: comprar suma, pagar la tarjeta resta. */
export type Medio = "efectivo" | "mercadopago" | "credito";

export const MEDIOS: Record<Medio, string> = { efectivo: "Efectivo", mercadopago: "Mercado Pago", credito: "Crédito" };

export const esMedio = (m: unknown): m is Medio => typeof m === "string" && m in MEDIOS;
/** Donde puede entrar plata: a la tarjeta no. */
export const esMedioDePlata = (m: unknown): m is "efectivo" | "mercadopago" => m === "efectivo" || m === "mercadopago";

/** Quién lleva su Haber. Hoy solo la pareja: el titular además tiene bancos, que no se siguen acá. */
export const sigueHaber = (rol: Rol) => rol === "pareja";

/** Desde cuándo se carga todo en la app: antes, la historia viene de la planilla y las cuotas no cuentan solas. */
export const INICIO_HABER = "2027-01-01";

export const PASES = {
  saque: { texto: "Saqué efectivo", detalle: "De Mercado Pago a efectivo", de: "mercadopago", a: "efectivo" },
  deposite: { texto: "Ingresé efectivo", detalle: "De efectivo a Mercado Pago", de: "efectivo", a: "mercadopago" },
  tarjeta_mp: { texto: "Pagué crédito con Mercado Pago", detalle: "Baja lo que debés", de: "mercadopago", a: "credito" },
  tarjeta_ef: { texto: "Pagué crédito en efectivo", detalle: "Baja lo que debés", de: "efectivo", a: "credito" },
} as const satisfies Record<string, { texto: string; detalle: string; de: Medio; a: Medio }>;
export type Pase = keyof typeof PASES;
