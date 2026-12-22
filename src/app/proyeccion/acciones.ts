"use server";

import { revalidatePath } from "next/cache";
import { exigirAcceso } from "@/lib/acceso";
import { leerMonto } from "@/lib/manual";
import { guardarAjustesDeProyeccion } from "@/lib/repositorio";

export type Resultado = { ok: true } | { ok: false; error: string } | null;

/** Vacío = que lo calcule Linguini. */
export async function ajustar(_: Resultado, form: FormData): Promise<Resultado> {
  const rol = await exigirAcceso();
  const leer = (campo: string) => {
    const t = String(form.get(campo) ?? "").trim();
    return t ? leerMonto(t) : null;
  };
  const ingreso = leer("ingreso");
  const gasto = leer("gasto");
  if ([ingreso, gasto].some((x) => x !== null && !(x >= 0 && x < 1e11))) return { ok: false, error: "Los montos tienen que ser números." };
  await guardarAjustesDeProyeccion(rol, { ingreso, gasto, aguinaldo: form.get("aguinaldo") === "on" });
  for (const r of ["/", "/proyeccion"]) revalidatePath(r);
  return { ok: true };
}
