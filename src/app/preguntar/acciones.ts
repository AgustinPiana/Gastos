"use server";

import { exigirAcceso } from "@/lib/acceso";
import { ErrorAgente, responder, type Mensaje } from "@/lib/agente/gemini";
import { apodoDelOtro, apodoPareja, apodoTitular } from "@/lib/config";
import { hoyAR } from "@/lib/manual";
import { filasDeSaldo, movimientosParaAnalisis } from "@/lib/repositorio";
import { calcularSaldo } from "@/lib/saldo";

export type Respuesta = { ok: true; texto: string } | { ok: false; error: string };

const MAX_MENSAJES = 12;
const MAX_LARGO = 2000;

export async function preguntar(historial: Mensaje[]): Promise<Respuesta> {
  const rol = await exigirAcceso();
  const charla = historial
    .filter((m) => (m.rol === "usuario" || m.rol === "agente") && typeof m.texto === "string" && m.texto.trim())
    .slice(-MAX_MENSAJES)
    .map((m) => ({ rol: m.rol, texto: m.texto.slice(0, MAX_LARGO) }));
  if (charla.at(-1)?.rol !== "usuario") return { ok: false, error: "No hay pregunta." };

  try {
    const filas = await movimientosParaAnalisis(rol);
    const texto = await responder(charla, {
      filas,
      otro: apodoDelOtro(rol),
      quien: rol === "yo" ? apodoTitular() : apodoPareja(),
      hoy: hoyAR(),
      mesEnCurso: hoyAR().slice(0, 7),
      saldo: async () => {
        // el saldo se guarda desde el titular: se da vuelta para la pareja
        const s = calcularSaldo(await filasDeSaldo());
        const signo = rol === "yo" ? 1 : -1;
        return { pesos: Math.round(s.ars * signo), dolares: Math.round(s.usd * signo * 100) / 100 };
      },
    });
    return { ok: true, texto };
  } catch (e) {
    if (e instanceof ErrorAgente) return { ok: false, error: e.message };
    console.error("Agente", e);
    return { ok: false, error: "Algo falló al responder. Probá de nuevo." };
  }
}
