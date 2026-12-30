import type { Rol } from "./acceso";

/** Sin base de datos: lo usan también los componentes del navegador. */

/** Quién sigue ingresos y deudas ("me deben"). Hoy los dos; queda la función por si alguno no lo quiere ver. */
export const sigueIngresos = (rol: Rol) => rol === "yo" || rol === "pareja";

/** Categoría de un ingreso que saldó una deuda: no suma como ingreso. No se elige a mano. */
export const DEVOLUCION = "Devolución";

/** Plata que entra pero hay que devolver: tampoco suma como ingreso. Esta sí se elige a mano. */
export const PRESTAMO = "Préstamo";
/** ¿Es plata que entró sin ser un ingreso? */
export const noSuma = (categoria: string | null | undefined) => categoria === DEVOLUCION || categoria === PRESTAMO;

export const CATEGORIAS_INGRESO = ["Sueldo", "Extras", "Ventas", "Regalos", "Rendimientos", "Otros ingresos", "Préstamo"] as const;
export type CategoriaIngreso = (typeof CATEGORIAS_INGRESO)[number];
export const esCategoriaIngreso = (c: string): c is CategoriaIngreso => (CATEGORIAS_INGRESO as readonly string[]).includes(c);

/** Partes iguales: el total entre quienes te deben y vos. Redondeado a pesos. */
export const parteIgual = (total: number, personas: number) => Math.round(total / (personas + 1));
