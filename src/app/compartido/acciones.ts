"use server";

import { revalidatePath } from "next/cache";
import { exigirAcceso, exigirTitular } from "@/lib/acceso";
import { redondear } from "@/lib/formato";
import { hoyAR, leerMonto, nuevoManual } from "@/lib/manual";
import { filasDePlanilla, leerHoja } from "@/lib/planilla";
import { filasDeSaldo, guardarMovimientos, reemplazarPlanilla, type MovimientoConfirmado } from "@/lib/repositorio";
import { calcularSaldo } from "@/lib/saldo";

const revalidar = () => {
  revalidatePath("/personales");
  revalidatePath("/compartido");
  revalidatePath("/movimientos");
  revalidatePath("/haber");
  revalidatePath("/");
};

/** "Saldamos": registra el pago que deja la cuenta en cero. */
export async function saldar(): Promise<void> {
  await exigirAcceso();
  const s = calcularSaldo(await filasDeSaldo());
  const movs: MovimientoConfirmado[] = [];
  if (Math.abs(s.ars) >= 1) {
    movs.push(nuevoManual(hoyAR(), "Saldamos", redondear(-s.ars), { tipo: "pago_pareja", pagadoPor: s.ars > 0 ? "pareja" : "yo" }));
  }
  if (Math.abs(s.usd) >= 0.01) {
    movs.push(nuevoManual(hoyAR(), "Saldamos (dólares)", redondear(-s.usd), { tipo: "pago_pareja", moneda: "USD", montoArs: 0 }));
  }
  await guardarMovimientos(movs);
  revalidar();
}

export type Resultado = { ok: true; mensaje: string } | { ok: false; error: string } | null;

/** Trae el historial de la planilla vieja: queda como saldo inicial. Se puede repetir sin duplicar. */
export async function importarPlanilla(_: Resultado, form: FormData): Promise<Resultado> {
  await exigirTitular();
  const link = String(form.get("link") ?? "").trim();
  const yo = String(form.get("yo") ?? "").trim();
  const anio = Number(form.get("anio"));
  const usdTexto = String(form.get("usd") ?? "").trim();
  const usd = usdTexto ? leerMonto(usdTexto.replace(/u\$?[sd]/i, "")) : 0;
  if (!link) return { ok: false, error: "Pegá el link de la planilla." };
  if (!yo) return { ok: false, error: "Falta cómo figurás vos en la columna «pagó»." };
  if (!(anio >= 2000 && anio <= 2100)) return { ok: false, error: "Año inválido." };
  if (Number.isNaN(usd)) return { ok: false, error: "El saldo en dólares no es un número." };

  try {
    const filas = await leerHoja(link, String(form.get("hoja") || "Gastos compartidos"));
    const movs = filasDePlanilla(filas, { anio, yo });
    if (!movs.length) return { ok: false, error: "No encontré filas con montos en esa hoja." };
    if (!movs.some((m) => m.pagadoPor === "yo")) {
      return { ok: false, error: `Ninguna fila tiene «${yo}» en la columna «pagó». Revisá cómo está escrito.` };
    }
    if (usd) {
      const ultima = movs.reduce((m, f) => (f.fecha > m ? f.fecha : m), "");
      movs.push({
        ...movs[0], id: `planilla:${anio}:usd`, fecha: ultima, periodo: ultima.slice(0, 7), descripcion: "Saldo en dólares de la planilla",
        comercio: "saldo en dolares", tipo: "pago_pareja", moneda: "USD", monto: usd, montoArs: 0, destino: null, categoria: null,
      });
    }
    const n = await reemplazarPlanilla(movs);
    revalidar();
    const s = calcularSaldo(await filasDeSaldo());
    const plata = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(Math.abs(s.inicial));
    return { ok: true, mensaje: `Importé ${n} filas. Según la planilla, ${s.inicial >= 0 ? "a tu favor" : "en contra tuyo"}: ${plata}.` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No pude leer la planilla." };
  }
}
