import { Suspense } from "react";
import { Encabezado } from "@/components/ui";
import { rolActual } from "@/lib/acceso";
import { agenteDisponible } from "@/lib/agente/gemini";
import { apodoPareja, apodoTitular } from "@/lib/config";
import { Chat } from "./chat";

export const metadata = { title: "Preguntale · Linguini" };

export default function Preguntar() {
  return (
    <>
      <Encabezado titulo="Preguntale" bajada="Promedios, en qué se fue la plata, por qué subió un mes. Las cuentas las hace Linguini; Gemini las explica." />
      <Suspense fallback={null}>
        <SegunQuien />
      </Suspense>
    </>
  );
}

async function SegunQuien() {
  const rol = (await rolActual()) ?? "yo";
  if (!agenteDisponible()) {
    return (
      <p className="panel max-w-xl text-sm text-tenue">
        Falta conectar Gemini: sacá una clave gratis en Google AI Studio y cargala en Vercel como <code className="text-tinta">GEMINI_API_KEY</code>.
      </p>
    );
  }
  return <Chat quien={rol === "yo" ? apodoTitular() : apodoPareja()} />;
}
