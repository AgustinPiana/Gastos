"use server";

import { revalidatePath } from "next/cache";
import { exigirAcceso } from "@/lib/acceso";
import { cambiarMedio, guardarHaber, paseManual } from "@/lib/haber";
import { hoyAR, leerMonto } from "@/lib/manual";
import { esMedio, INICIO_HABER, PASES, sigueHaber, type Pase } from "@/lib/medios";
import { leerPlanillaPropia } from "@/lib/planilla-propia";
import { guardarMovimientos, reemplazarPlanillaPropia } from "@/lib/repositorio";

export type Resultado = { ok: true; mensaje: string } | { ok: false; error: string } | null;

const revalidar = () => {
  for (const r of ["/", "/haber", "/movimientos", "/ingresos"]) revalidatePath(r);
};

async function quienSigue() {
  const rol = await exigirAcceso();
  if (!sigueHaber(rol)) throw new Error("Sin acceso");
  return rol;
}

/** Lo que tiene hoy: al empezar, o para corregir si no coincide con la realidad. */
export async function decirCuantoTengo(_: Resultado, form: FormData): Promise<Resultado> {
  const rol = await quienSigue();
  const leer = (campo: string) => leerMonto(String(form.get(campo) ?? "").trim() || "0");
  const real = { efectivo: leer("efectivo"), mercadopago: leer("mercadopago"), credito: leer("credito") };
  if (Object.values(real).some((x) => !(Math.abs(x) < 1e11))) return { ok: false, error: "Los montos tienen que ser números." };
  await guardarHaber(rol, real);
  revalidar();
  return { ok: true, mensaje: "Listo, queda así desde hoy." };
}

export async function moverPlata(_: Resultado, form: FormData): Promise<Resultado> {
  const rol = await quienSigue();
  const pase = String(form.get("pase") ?? "");
  const monto = leerMonto(String(form.get("monto") ?? ""));
  const fecha = String(form.get("fecha") ?? "");
  if (!Object.hasOwn(PASES, pase)) return { ok: false, error: "Elegí qué hiciste." };
  if (!(monto > 0)) return { ok: false, error: "El monto tiene que ser un número mayor a cero." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(fecha))) return { ok: false, error: "Falta la fecha." };
  if (fecha > hoyAR()) return { ok: false, error: "La fecha no puede ser futura." };
  await guardarMovimientos([paseManual(rol, { fecha, monto, pase: pase as Pase })]);
  revalidar();
  return { ok: true, mensaje: `Listo: ${PASES[pase as Pase].texto.toLowerCase()}.` };
}

export async function elegirMedio(id: string, medio: string): Promise<void> {
  const rol = await quienSigue();
  if (!esMedio(medio) || !(await cambiarMedio(rol, id, medio))) throw new Error("No se pudo guardar");
  revalidar();
}

export interface ResumenPlanilla {
  movimientos: number; desde: string; hasta: string; entro: number; salio: number; saldo: number; debe: number;
  repetidas: number; pendientes: string[]; sinMonto: string[];
}
export type RespuestaPlanilla = { ok: true; resumen: ResumenPlanilla } | { ok: false; error: string };

async function procesarPlanilla(form: FormData, guardar: boolean): Promise<RespuestaPlanilla> {
  const rol = await quienSigue();
  const f = form.get("archivo");
  if (!(f instanceof File) || !f.size) return { ok: false, error: "Elegí el archivo." };
  // el año no está en las filas: sale del nombre ("gastos_2026.xlsx") o es el del último cierre
  const hoy = hoyAR();
  const anio = Number(f.name.match(/20\d\d/)?.[0] ?? (hoy.slice(5, 7) === "01" ? Number(hoy.slice(0, 4)) - 1 : hoy.slice(0, 4)));
  // desde 2027 se carga en la app: una planilla de esos meses contaría todo dos veces
  if (`${anio}-12-31` >= INICIO_HABER) return { ok: false, error: `La planilla es de ${anio}, y desde ${INICIO_HABER.slice(0, 4)} se carga en Linguini.` };
  let p;
  try {
    p = leerPlanillaPropia(new Uint8Array(await f.arrayBuffer()), rol, anio);
  } catch (e) {
    return { ok: false, error: e instanceof Error && /^(Fila|No encontré|La |El |«)/.test(e.message) ? e.message : "No pude leer el archivo. Tiene que ser un Excel (.xlsx)." };
  }
  if (guardar) {
    await reemplazarPlanillaPropia(rol, p.movimientos, p.pendientes);
    for (const r of ["/", "/haber", "/movimientos", "/ingresos", "/personales", "/cuotas", "/proyeccion"]) revalidatePath(r);
  }
  return {
    ok: true,
    resumen: {
      movimientos: p.movimientos.length, desde: p.desde, hasta: p.hasta, entro: p.entro, salio: p.salio, saldo: p.saldo, debe: p.debe,
      repetidas: p.repetidas.cantidad, sinMonto: p.sinMonto, pendientes: p.pendientes.map((x) => (x.veces > 1 ? `${x.nombre} (${x.veces} cuotas)` : x.nombre)),
    },
  };
}

/** Solo lee y cuenta qué entendió. */
export async function leerMiPlanilla(form: FormData): Promise<RespuestaPlanilla> {
  return procesarPlanilla(form, false);
}

export async function traerMiPlanilla(form: FormData): Promise<RespuestaPlanilla> {
  return procesarPlanilla(form, true);
}
