"use server";

import { revalidatePath } from "next/cache";
import { exigirAcceso } from "@/lib/acceso";
import { esCategoria } from "@/lib/categorias";
import {
  actualizarMovimiento, aplicarReglaAGuardados, comercioYDestino, guardarReglas, obtenerReglas, puedeEditar, quitarManualDe, type CambioMovimiento,
} from "@/lib/repositorio";
import { noSeAprende, reglaQueAplica } from "@/lib/reglas";

const revalidar = () => {
  revalidatePath("/movimientos");
  revalidatePath("/compartido");
  revalidatePath("/reglas");
  revalidatePath("/");
};

/**
 * Corrige un movimiento. Con `recordar`, además aprende el comercio como regla
 * y acomoda los demás gastos guardados del mismo comercio.
 */
export async function corregirMovimiento(id: string, c: CambioMovimiento): Promise<void> {
  const rol = await exigirAcceso();
  if (!(await puedeEditar(rol, id))) throw new Error("Sin acceso");
  if (c.destino && c.destino !== "personal" && c.destino !== "compartido") throw new Error("Destino inválido");
  if (c.categoria && !esCategoria(c.categoria)) throw new Error("Categoría inválida");
  if (c.parteMia !== undefined && !(c.parteMia >= 0 && c.parteMia <= 100)) throw new Error("Parte inválida");
  if (c.pagadoPor && c.pagadoPor !== "yo" && c.pagadoPor !== "pareja") throw new Error("Pagador inválido");
  await actualizarMovimiento(id, c);
  revalidar();
}

export type Recordado = { ok: true; otros: number } | { ok: false; motivo: string };

/**
 * "Siempre es esta categoría": crea (o corrige) la regla del comercio con la categoría sola
 * —personal o compartido se sigue eligiendo en cada gasto— y acomoda los demás gastos iguales.
 */
export async function recordarCategoria(id: string, categoria: string): Promise<Recordado> {
  const rol = await exigirAcceso();
  if (!(await puedeEditar(rol, id))) throw new Error("Sin acceso");
  if (!esCategoria(categoria)) throw new Error("Categoría inválida");
  const m = await comercioYDestino(id);
  if (!m?.comercio) return { ok: false, motivo: "Este gasto no tiene comercio para recordar." };
  if (noSeAprende(reglaQueAplica({ comercio: m.comercio, fuente: "manual" }, await obtenerReglas()))) {
    return { ok: false, motivo: "Ese comercio está marcado para preguntar siempre (en Reglas)." };
  }
  const regla = { patron: m.comercio, coincidencia: "contiene" as const, fuente: null, destino: "libre" as const, categoria, origen: "aprendida" as const };
  await guardarReglas([regla]);
  const otros = Math.max(0, (await aplicarReglaAGuardados(regla)) - 1);
  revalidar();
  return { ok: true, otros };
}

export async function quitarManual(id: string): Promise<void> {
  const rol = await exigirAcceso();
  await quitarManualDe(rol, id);
  revalidar();
}
