"use server";

import { revalidatePath } from "next/cache";
import { exigirAcceso } from "@/lib/acceso";
import { esCategoria } from "@/lib/categorias";
import { actualizarMovimiento, quitarMovimientoManual, type CambioMovimiento } from "@/lib/repositorio";

const revalidar = () => {
  revalidatePath("/movimientos");
  revalidatePath("/compartido");
  revalidatePath("/");
};

export async function corregirMovimiento(id: string, c: CambioMovimiento): Promise<void> {
  await exigirAcceso();
  if (c.destino && c.destino !== "personal" && c.destino !== "compartido") throw new Error("Destino inválido");
  if (c.categoria && !esCategoria(c.categoria)) throw new Error("Categoría inválida");
  if (c.parteMia !== undefined && !(c.parteMia >= 0 && c.parteMia <= 100)) throw new Error("Parte inválida");
  if (c.pagadoPor && c.pagadoPor !== "yo" && c.pagadoPor !== "pareja") throw new Error("Pagador inválido");
  await actualizarMovimiento(id, c);
  revalidar();
}

export async function quitarManual(id: string): Promise<void> {
  await exigirAcceso();
  await quitarMovimientoManual(id);
  revalidar();
}
