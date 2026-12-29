"use server";

import { revalidatePath } from "next/cache";
import { exigirAcceso } from "@/lib/acceso";
import { esCategoria } from "@/lib/categorias";
import { sumarMeses } from "@/lib/cuotas";
import { hoyAR, leerMonto } from "@/lib/manual";
import { guardarCuotaCargada, quitarCuotaCargada } from "@/lib/repositorio";

export type Resultado = { ok: true; mensaje: string } | { ok: false; error: string } | null;

const revalidar = () => {
  for (const r of ["/", "/cuotas", "/proyeccion", "/haber", "/personales", "/compartido", "/movimientos"]) revalidatePath(r);
};

export async function cargarCuotas(_: Resultado, form: FormData): Promise<Resultado> {
  const rol = await exigirAcceso();
  const nombre = String(form.get("nombre") ?? "").trim().slice(0, 60);
  const monto = leerMonto(String(form.get("monto") ?? ""));
  const total = Number(form.get("total"));
  const proxima = Number(form.get("proxima"));
  const periodo = String(form.get("periodo") ?? "");
  const hoy = hoyAR().slice(0, 7);
  if (!nombre) return { ok: false, error: "Falta qué compraste." };
  if (!(monto > 0)) return { ok: false, error: "El monto tiene que ser un número mayor a cero." };
  if (!Number.isInteger(total) || total < 1 || total > 60) return { ok: false, error: "Las cuotas tienen que ser entre 1 y 60." };
  if (!Number.isInteger(proxima) || proxima < 1 || proxima > total) return { ok: false, error: `La próxima cuota tiene que ser entre 1 y ${total}.` };
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo) || periodo < hoy || periodo > sumarMeses(hoy, 12)) return { ok: false, error: "Elegí en qué mes la pagás." };
  const categoria = String(form.get("categoria") ?? "");
  if (!esCategoria(categoria)) return { ok: false, error: "Elegí una categoría." };
  await guardarCuotaCargada(rol, { categoria, nombre, monto, total, proxima, periodo, compartida: form.get("destino") === "compartido" });
  revalidar();
  return { ok: true, mensaje: `Listo: ${nombre}.` };
}

export async function borrarCuotas(id: number): Promise<void> {
  const rol = await exigirAcceso();
  if (!Number.isInteger(id)) throw new Error("Id inválido");
  await quitarCuotaCargada(rol, id);
  revalidar();
}
