"use server";

import { revalidatePath } from "next/cache";
import { exigirTitular } from "@/lib/acceso";
import { esCategoria } from "@/lib/categorias";
import {
  actualizarMovimiento, aplicarReglaAGuardados, comercioYDestino, guardarReglas, obtenerReglas, quitarMovimientoManual, type CambioMovimiento,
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
export async function corregirMovimiento(id: string, c: CambioMovimiento, recordar = false): Promise<number> {
  await exigirTitular();
  if (c.destino && c.destino !== "personal" && c.destino !== "compartido") throw new Error("Destino inválido");
  if (c.categoria && !esCategoria(c.categoria)) throw new Error("Categoría inválida");
  if (c.parteMia !== undefined && !(c.parteMia >= 0 && c.parteMia <= 100)) throw new Error("Parte inválida");
  if (c.pagadoPor && c.pagadoPor !== "yo" && c.pagadoPor !== "pareja") throw new Error("Pagador inválido");
  await actualizarMovimiento(id, c);

  let otros = 0;
  const m = recordar && c.categoria && esCategoria(c.categoria) ? await comercioYDestino(id) : null;
  // un comercio marcado "preguntar siempre" (a veces salidas, a veces kiosco…) no se aprende
  const marcado = m?.comercio ? noSeAprende(reglaQueAplica({ comercio: m.comercio, fuente: "manual" }, await obtenerReglas())) : false;
  if (m?.comercio && !marcado && c.categoria && esCategoria(c.categoria)) {
    const regla = {
      patron: m.comercio, coincidencia: "contiene" as const, fuente: null,
      destino: m.destino ?? "personal", categoria: c.categoria, origen: "aprendida" as const,
    };
    await guardarReglas([regla]);
    // a los ya guardados solo se les cambia la categoría: el destino de cada uno queda como está
    otros = Math.max(0, (await aplicarReglaAGuardados({ ...regla, destino: "preguntar" })) - 1);
  }
  revalidar();
  return otros;
}

export async function quitarManual(id: string): Promise<void> {
  await exigirTitular();
  await quitarMovimientoManual(id);
  revalidar();
}
