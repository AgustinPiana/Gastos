"use server";

import { revalidatePath } from "next/cache";
import { exigirAcceso } from "@/lib/acceso";
import { esCategoria } from "@/lib/categorias";
import { cambiarGrupo } from "@/lib/grupos";
import { normalizarComercio } from "@/lib/formato";
import { actualizarRegla, aplicarReglaAGuardados, guardarReglas, quitarRegla, type ReglaNueva } from "@/lib/repositorio";

const FUENTES = ["mercadopago", "santander", "macro"];

function validar(r: ReglaNueva): ReglaNueva {
  const patron = normalizarComercio(r.patron);
  if (patron.length < 2) throw new Error("El texto de la regla es muy corto.");
  if (!["contiene", "exacto"].includes(r.coincidencia)) throw new Error("Coincidencia inválida.");
  if (!["personal", "compartido", "preguntar", "libre"].includes(r.destino)) throw new Error("Destino inválido.");
  if (r.categoria && !esCategoria(r.categoria)) throw new Error("Categoría inválida.");
  if (r.fuente && !FUENTES.includes(r.fuente)) throw new Error("Fuente inválida.");
  return { ...r, patron, origen: "aprendida", nombre: r.nombre?.trim().slice(0, 60) || null };
}

const revalidar = (aplicada: boolean) => {
  revalidatePath("/reglas");
  if (aplicada) {
    revalidatePath("/");
    revalidatePath("/movimientos");
    revalidatePath("/compartido");
  }
};

/** Pasa una categoría a otro grupo. Vale para los dos y para todo lo ya cargado. */
export async function moverCategoria(categoria: string, grupo: string): Promise<void> {
  await exigirAcceso();
  if (!(await cambiarGrupo(categoria, grupo))) throw new Error("Categoría o grupo inválido.");
  for (const r of ["/reglas", "/", "/personales"]) revalidatePath(r);
}

export interface ResultadoRegla {
  aplicadaA: number;
}

/** Crea o edita una regla. Con `aplicar`, también corrige los gastos ya guardados que coinciden. */
export async function guardarRegla(id: number | null, regla: ReglaNueva, aplicar: boolean): Promise<ResultadoRegla> {
  await exigirAcceso();
  const r = validar(regla);
  if (id === null) await guardarReglas([r]);
  else await actualizarRegla(id, r);
  const aplicadaA = aplicar ? await aplicarReglaAGuardados(r) : 0;
  revalidar(aplicar);
  return { aplicadaA };
}

export async function eliminarRegla(id: number): Promise<void> {
  await exigirAcceso();
  await quitarRegla(id);
  revalidar(false);
}
