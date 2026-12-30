import { nombreVisible } from "./analisis";
import type { Fuente } from "./tipos";

/**
 * Procesadores de pago que cobran para otras tiendas (Shein, AliExpress, apps de afuera):
 * el resumen trae su nombre y no el de la tienda.
 */
export const esIntermediario = (descripcion: string) => /\b(ebanx|dlocal|dlo\*|payu)/i.test(descripcion);

/** Cómo se muestra un gasto: el nombre que le pusieron, o lo que dice el resumen. */
export function nombreDeGasto(f: { fuente: Fuente; descripcion: string; comercio?: string; nota?: string | null }): string {
  if (f.nota) return f.nota;
  if (f.fuente === "manual" || f.fuente === "planilla" || f.fuente === "planilla_propia" || !f.comercio) return f.descripcion;
  return nombreVisible(f.comercio) || f.descripcion;
}

/** ¿Coincide con lo que se busca? (sin acentos ni mayúsculas, en el nombre visible y en el original) */
export function coincide(texto: string, ...campos: (string | null | undefined)[]): boolean {
  const n = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const q = n(texto.trim());
  return !q || campos.some((c) => c && n(c).includes(q));
}
