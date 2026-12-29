"use server";

import { revalidatePath } from "next/cache";
import { exigirAcceso } from "@/lib/acceso";
import { esCategoria } from "@/lib/categorias";
import { guardarDeudas } from "@/lib/deudas";
import { parteIgual, sigueIngresos } from "@/lib/ingresos";
import { gastoManual, leerMonto, MOTIVOS, plataManual, type Motivo, type Reparto } from "@/lib/manual";
import { esMedio, esMedioDePlata, sigueHaber } from "@/lib/medios";
import { actualizarMovimiento, borrarMovimiento, cambiarFechaManual, guardarMovimientos, puedeEditar, recuperarBorrado } from "@/lib/repositorio";

export type Resultado = { ok: true; mensaje: string } | { ok: false; error: string } | null;

const revalidar = () => {
  for (const r of ["/", "/personales", "/compartido", "/movimientos", "/ingresos", "/cuotas", "/proyeccion", "/haber"]) revalidatePath(r);
};

const fechaValida = (f: string) => /^\d{4}-\d{2}-\d{2}$/.test(f) && !Number.isNaN(Date.parse(f));

export async function cargarGasto(_: Resultado, form: FormData): Promise<Resultado> {
  const rol = await exigirAcceso();
  const fecha = String(form.get("fecha") ?? "");
  const descripcion = String(form.get("descripcion") ?? "").trim();
  const monto = leerMonto(String(form.get("monto") ?? ""));
  const categoria = String(form.get("categoria") ?? "Sin categoría");
  const reparto = String(form.get("reparto") ?? "mitad") as Reparto;

  if (!fechaValida(fecha)) return { ok: false, error: "Falta la fecha." };
  if (!descripcion) return { ok: false, error: "Falta qué fue." };
  if (!(monto > 0)) return { ok: false, error: "El monto tiene que ser un número mayor a cero." };
  if (!esCategoria(categoria)) return { ok: false, error: "Categoría inválida." };
  if (!["mitad", "mio", "otro"].includes(reparto)) return { ok: false, error: "Reparto inválido." };
  const compartido = form.get("destino") === "compartido";
  const pagoYo = !compartido || form.get("pago") !== "otro";
  const medio = form.get("medio");
  if (sigueHaber(rol) && pagoYo && !esMedio(medio)) return { ok: false, error: "Falta con qué lo pagaste." };

  const m = gastoManual(rol, {
    fecha, descripcion, monto, categoria, reparto,
    compartido, pagoYo, medio: sigueHaber(rol) && esMedio(medio) ? medio : null,
  });
  await guardarMovimientos([m]);
  // "¿pagaste por otros?": partes iguales entre quienes te deben y vos
  const deben = String(form.get("deben") ?? "").split(/[,;\n]| y /).map((x) => x.trim()).filter(Boolean).slice(0, 20);
  let extra = "";
  if (deben.length && m.destino === "personal" && sigueIngresos(rol)) {
    const parte = parteIgual(monto, deben.length);
    if (!(await guardarDeudas(rol, m.id, deben.map((quien) => ({ quien, monto: parte }))))) {
      extra = ` Te deben ${deben.length === 1 ? deben[0] : `${deben.slice(0, -1).join(", ")} y ${deben.at(-1)}`} (${new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(parte)} cada uno).`;
    }
  }
  revalidar();
  return { ok: true, mensaje: `Listo: ${descripcion}${m.destino === "compartido" ? " (compartido)" : ""}.${extra}` };
}

export async function cargarPlata(_: Resultado, form: FormData): Promise<Resultado> {
  const rol = await exigirAcceso();
  const fecha = String(form.get("fecha") ?? "");
  const monto = leerMonto(String(form.get("monto") ?? ""));
  const motivo = String(form.get("motivo") ?? "transferencia") as Motivo;
  if (!fechaValida(fecha)) return { ok: false, error: "Falta la fecha." };
  if (!(monto > 0)) return { ok: false, error: "El monto tiene que ser un número mayor a cero." };
  if (!(motivo in MOTIVOS)) return { ok: false, error: "Motivo inválido." };
  const medio = form.get("medio");
  if (sigueHaber(rol) && !esMedioDePlata(medio)) return { ok: false, error: "Falta si fue en efectivo o por Mercado Pago." };

  await guardarMovimientos([plataManual(rol, {
    fecha, monto, motivo, nota: String(form.get("nota") ?? "").trim().slice(0, 120), diYo: form.get("direccion") !== "recibi",
    medio: sigueHaber(rol) && esMedioDePlata(medio) ? medio : null,
  })]);
  revalidar();
  return { ok: true, mensaje: `Listo: ${MOTIVOS[motivo].toLowerCase()} anotado.` };
}

/** Borra un movimiento (a mano o importado). Queda en la papelera, en Movimientos. */
export async function borrar(id: string): Promise<void> {
  const rol = await exigirAcceso();
  await borrarMovimiento(rol, id);
  revalidar();
}

export async function recuperar(id: string): Promise<void> {
  const rol = await exigirAcceso();
  await recuperarBorrado(rol, id);
  revalidar();
}

/** Cambiar la categoría desde Personales o Compartidos. */
export async function cambiarCategoria(id: string, categoria: string): Promise<void> {
  const rol = await exigirAcceso();
  if (!esCategoria(categoria)) throw new Error("Categoría inválida");
  if (!(await puedeEditar(rol, id))) throw new Error("Sin acceso");
  await actualizarMovimiento(id, { categoria });
  revalidar();
}

/** Ponerle nombre propio a un gasto (por ejemplo, qué era ese "EBANX S.A."). Vacío vuelve al original. */
export async function renombrar(id: string, nota: string): Promise<void> {
  const rol = await exigirAcceso();
  if (!(await puedeEditar(rol, id))) throw new Error("Sin acceso");
  await actualizarMovimiento(id, { nota: nota.slice(0, 60) });
  revalidar();
}

/** Corregir la fecha de algo cargado a mano. Si cambia de mes, pasa a contar en el mes nuevo. */
export async function cambiarFecha(id: string, fecha: string): Promise<void> {
  const rol = await exigirAcceso();
  if (!fechaValida(fecha)) throw new Error("Fecha inválida");
  if (!(await cambiarFechaManual(rol, id, fecha))) throw new Error("Sin acceso");
  revalidar();
}

/** Que un gasto no cuente (un viaje con amigos, algo que no es tuyo ni compartido), o volver a contarlo. */
export async function contarGasto(id: string, cuenta: boolean): Promise<void> {
  const rol = await exigirAcceso();
  if (!(await puedeEditar(rol, id))) throw new Error("Sin acceso");
  await actualizarMovimiento(id, { cuenta });
  revalidar();
}
