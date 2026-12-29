"use server";

import { revalidatePath } from "next/cache";
import { exigirAcceso } from "@/lib/acceso";
import { cambiarCategoriaIngreso, desmarcarCobrada, guardarDeudas, ingresoManual, marcarCobrada } from "@/lib/deudas";
import { esCategoriaIngreso, sigueIngresos } from "@/lib/ingresos";
import { leerMonto } from "@/lib/manual";
import { esMedioDePlata, sigueHaber } from "@/lib/medios";
import { guardarMovimientos } from "@/lib/repositorio";

export type Resultado = { ok: true; mensaje: string } | { ok: false; error: string } | null;

const revalidar = () => {
  for (const r of ["/", "/personales", "/ingresos", "/movimientos", "/cuotas", "/proyeccion", "/haber"]) revalidatePath(r);
};

async function quienSigue() {
  const rol = await exigirAcceso();
  if (!sigueIngresos(rol)) throw new Error("Sin acceso");
  return rol;
}

const ERRORES = {
  "no-es-tuyo": "Ese gasto no es tuyo.",
  "no-es-gasto": "Solo se puede en un gasto personal.",
  "supera-el-total": "Lo que te deben no puede pasar el total del gasto.",
  datos: "Falta el nombre o el monto de alguien.",
} as const;

/** Quiénes te deben de un gasto y cuánto. Lista vacía = nadie (las ya cobradas quedan). */
export async function guardarQuienesDeben(movimientoId: string, lista: { quien: string; monto: number }[]): Promise<string | null> {
  const rol = await quienSigue();
  const error = await guardarDeudas(rol, movimientoId, lista.slice(0, 20));
  if (error) return ERRORES[error];
  revalidar();
  return null;
}

/** Te pagaron (con el ingreso que lo saldó, si se sabe; si no, dónde te entró). */
export async function meCobro(deudaId: number, cobroId: string | null = null, medio: string | null = null): Promise<void> {
  const rol = await quienSigue();
  await marcarCobrada(rol, deudaId, cobroId, sigueHaber(rol) && esMedioDePlata(medio) ? medio : null);
  revalidar();
}

export async function deshacerCobro(deudaId: number): Promise<void> {
  const rol = await quienSigue();
  await desmarcarCobrada(rol, deudaId);
  revalidar();
}

export async function categoriaDeIngreso(id: string, categoria: string): Promise<void> {
  const rol = await quienSigue();
  if (!esCategoriaIngreso(categoria)) throw new Error("Categoría inválida");
  await cambiarCategoriaIngreso(rol, id, categoria);
  revalidar();
}

export async function cargarIngreso(_: Resultado, form: FormData): Promise<Resultado> {
  const rol = await quienSigue();
  const fecha = String(form.get("fecha") ?? "");
  const descripcion = String(form.get("descripcion") ?? "").trim().slice(0, 120);
  const monto = leerMonto(String(form.get("monto") ?? ""));
  const categoria = String(form.get("categoria") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(fecha))) return { ok: false, error: "Falta la fecha." };
  if (!descripcion) return { ok: false, error: "Falta qué fue." };
  if (!(monto > 0)) return { ok: false, error: "El monto tiene que ser un número mayor a cero." };
  if (!esCategoriaIngreso(categoria)) return { ok: false, error: "Categoría inválida." };
  const medio = form.get("medio");
  if (sigueHaber(rol) && !esMedioDePlata(medio)) return { ok: false, error: "Falta dónde te entró." };
  await guardarMovimientos([ingresoManual(rol, { fecha, descripcion, monto, categoria, medio: sigueHaber(rol) && esMedioDePlata(medio) ? medio : null })]);
  revalidar();
  return { ok: true, mensaje: `Listo: ${descripcion}.` };
}
