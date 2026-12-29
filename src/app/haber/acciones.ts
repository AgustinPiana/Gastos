"use server";

import { revalidatePath } from "next/cache";
import { exigirAcceso } from "@/lib/acceso";
import { cambiarMedio, guardarHaber, paseManual } from "@/lib/haber";
import { hoyAR, leerMonto } from "@/lib/manual";
import { esMedio, PASES, sigueHaber, type Pase } from "@/lib/medios";
import { guardarMovimientos } from "@/lib/repositorio";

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
