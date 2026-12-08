"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { exigirAcceso } from "@/lib/acceso";
import { esCategoria } from "@/lib/categorias";
import { normalizarComercio, parseMontoAR, redondear } from "@/lib/formato";
import { filasDePlanilla, leerHoja } from "@/lib/planilla";
import { filasDeSaldo, guardarMovimientos, reemplazarPlanilla, type MovimientoConfirmado } from "@/lib/repositorio";
import { calcularSaldo } from "@/lib/saldo";

const hoy = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10); // hora de Argentina

function manual(fecha: string, descripcion: string, monto: number, extra: Partial<MovimientoConfirmado>): MovimientoConfirmado {
  return {
    id: `manual:${randomUUID()}`, fuente: "manual", fecha, periodo: fecha.slice(0, 7), descripcion,
    comercio: normalizarComercio(descripcion), monto, moneda: "ARS", montoArs: monto, cuota: null,
    tipo: "gasto", referencia: null, archivo: "a mano", destino: null, categoria: null, pagadoPor: "yo", parteMia: 100,
    ...extra,
  };
}

/** Acepta "15.000,50", "15000,5", "15000.50" o "$ 15.000". NaN si no es un número. */
function leerMonto(texto: string): number {
  const t = texto.replace(/\$|\s/g, "");
  if (/^-?\d+\.\d{1,2}$/.test(t)) return Number(t); // punto decimal
  return parseMontoAR(t);
}

const revalidar = () => {
  revalidatePath("/compartido");
  revalidatePath("/movimientos");
  revalidatePath("/");
};

/** "Saldamos": registra el pago que deja la cuenta en cero. */
export async function saldar(): Promise<void> {
  await exigirAcceso();
  const s = calcularSaldo(await filasDeSaldo());
  const movs: MovimientoConfirmado[] = [];
  if (Math.abs(s.ars) >= 1) {
    movs.push(manual(hoy(), "Saldamos", redondear(-s.ars), { tipo: "pago_pareja", pagadoPor: s.ars > 0 ? "pareja" : "yo" }));
  }
  if (Math.abs(s.usd) >= 0.01) {
    movs.push(manual(hoy(), "Saldamos (dólares)", redondear(-s.usd), { tipo: "pago_pareja", moneda: "USD", montoArs: 0 }));
  }
  await guardarMovimientos(movs);
  revalidar();
}

export type Resultado = { ok: true; mensaje: string } | { ok: false; error: string } | null;

/** Un gasto que no aparece en ningún resumen: lo pagó ella, fue en efectivo, etc. */
export async function cargarGasto(_: Resultado, form: FormData): Promise<Resultado> {
  await exigirAcceso();
  const fecha = String(form.get("fecha") ?? "");
  const descripcion = String(form.get("descripcion") ?? "").trim();
  const monto = leerMonto(String(form.get("monto") ?? ""));
  const pagadoPor = form.get("pagadoPor") === "pareja" ? "pareja" : "yo";
  const reparto = String(form.get("reparto") ?? "mitad");
  const categoria = String(form.get("categoria") ?? "Otros");

  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { ok: false, error: "Falta la fecha." };
  if (!descripcion) return { ok: false, error: "Falta la descripción." };
  if (!(monto > 0)) return { ok: false, error: "El monto tiene que ser un número mayor a cero." };
  if (!esCategoria(categoria)) return { ok: false, error: "Categoría inválida." };

  const parteMia = reparto === "mio" ? 100 : reparto === "suyo" ? 0 : 50;
  // Pagado por vos y todo tuyo es un gasto personal más; lo demás entra en la cuenta compartida.
  const destino = pagadoPor === "yo" && parteMia === 100 ? "personal" : "compartido";
  await guardarMovimientos([manual(fecha, descripcion, monto, { destino, categoria, pagadoPor, parteMia })]);
  revalidar();
  return { ok: true, mensaje: `Cargado: ${descripcion}.` };
}

/** Trae el historial de la planilla vieja: queda como saldo inicial. Se puede repetir sin duplicar. */
export async function importarPlanilla(_: Resultado, form: FormData): Promise<Resultado> {
  await exigirAcceso();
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
