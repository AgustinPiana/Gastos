import type { Categoria } from "./categorias";
import { normalizarComercio, redondear } from "./formato";
import type { MovimientoConfirmado } from "./repositorio";

/**
 * Importa el historial de la planilla compartida vieja (Google Sheets).
 *
 * Columnas de la hoja "Gastos compartidos":
 *   día | mes | categoría | descripción | total | pagó (nombre de cada uno) | evaluación | % pareja | debe | % yo | debe
 *
 * Lógica de la planilla: quien figura en "pagó" puso el total y cada uno debe su porcentaje.
 * Las transferencias entre ustedes siguen la misma lógica (pagó uno, el otro debe el 100 %).
 *
 * Se leen los valores exactos (con decimales) por la API de visualización de Google,
 * que funciona con cualquier planilla compartida por link.
 */

const CATEGORIAS: Record<string, Categoria> = {
  "alimentos": "Alimentos",
  "salidas": "Salidas",
  "internet": "Internet y teléfono",
  "auto": "Auto",
  "imprevistos / otros": "Otros",
  "extras para casa": "Casa",
  "alquiler": "Alquiler",
  "regalos": "Regalos",
  "seguro incendio": "Seguros",
  "seguro auto": "Seguros",
  "luz": "Luz",
  "expensas": "Expensas",
  "gas": "Gas",
  "mascota": "Gatos",
  "gatos": "Gatos",
  "tuenti": "Tuenti",
  "viajes": "Viajes",
  "municipal": "Casa",
};

export function idDePlanilla(link: string): string {
  const m = link.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/) ?? link.match(/^([a-zA-Z0-9_-]{20,})$/);
  if (!m) throw new Error("No parece un link de Google Sheets");
  return m[1];
}

type Celda = { v: unknown } | null;

export async function leerHoja(link: string, hoja: string): Promise<Celda[][]> {
  const url = `https://docs.google.com/spreadsheets/d/${idDePlanilla(link)}/gviz/tq?tqx=out:json&headers=2&sheet=${encodeURIComponent(hoja)}`;
  const res = await fetch(url, { cache: "no-store" });
  const texto = await res.text();
  if (!res.ok || !texto.includes("setResponse")) {
    throw new Error("No pude leer la planilla. ¿Está compartida como «cualquier persona con el link puede ver»?");
  }
  const json = JSON.parse(texto.slice(texto.indexOf("(") + 1, texto.lastIndexOf(")")));
  if (json.status !== "ok") throw new Error(`Google respondió: ${json.errors?.[0]?.detailed_message ?? json.status}`);
  return json.table.rows.map((r: { c: Celda[] }) => r.c);
}

export interface OpcionesPlanilla {
  anio: number;
  /** Nombre con el que figurás vos en la columna "pagó" (por ejemplo, tu apodo). */
  yo: string;
}

const num = (c: Celda | undefined) => (typeof c?.v === "number" ? c.v : null);
const txt = (c: Celda | undefined) => (c?.v == null ? "" : String(c.v).trim());

export function filasDePlanilla(filas: Celda[][], o: OpcionesPlanilla): MovimientoConfirmado[] {
  const res: MovimientoConfirmado[] = [];
  filas.forEach((c, i) => {
    const total = num(c[4]);
    const mes = num(c[1]);
    const descripcion = txt(c[3]);
    if (!total || !mes || (!descripcion && !txt(c[2]))) return; // filas vacías (vienen precargadas con fórmulas)

    // sin día → el 1; y nunca más allá del último día del mes
    const dia = Math.min(Math.max(1, num(c[0]) ?? 1), new Date(o.anio, mes, 0).getDate());
    const fecha = `${o.anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
    const pagoYo = txt(c[5]).toLowerCase() === o.yo.toLowerCase();
    const parteMia = redondear((num(c[9]) ?? 0) * 100);
    const parteSuya = redondear((num(c[7]) ?? 0) * 100);
    const categoriaVieja = txt(c[2]).toLowerCase();
    const base = {
      id: `planilla:${o.anio}:${i}`,
      fuente: "planilla" as const,
      fecha,
      periodo: fecha.slice(0, 7),
      descripcion: descripcion || txt(c[2]),
      comercio: normalizarComercio(descripcion || txt(c[2])),
      moneda: "ARS" as const,
      cuota: null,
      referencia: null,
      archivo: "planilla",
    };

    if (categoriaVieja.startsWith("transferencias")) {
      // Plata que se pasaron entre ustedes. Positivo = te deben más (pagaste vos lo que era del otro).
      const aporte = pagoYo ? (total * parteSuya) / 100 : -(total * parteMia) / 100;
      res.push({ ...base, monto: redondear(aporte), montoArs: redondear(aporte), tipo: "pago_pareja", destino: null, categoria: null, pagadoPor: pagoYo ? "yo" : "pareja", parteMia: 100 });
    } else {
      res.push({
        ...base, monto: total, montoArs: total, tipo: "gasto", destino: "compartido",
        categoria: CATEGORIAS[categoriaVieja] ?? "Otros", pagadoPor: pagoYo ? "yo" : "pareja", parteMia,
      });
    }
  });
  return res;
}
