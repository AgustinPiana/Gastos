import { io } from "next/cache";
import { Suspense } from "react";
import { Encabezado } from "@/components/ui";
import { obtenerReglas } from "@/lib/repositorio";
import { ListaReglas, NuevaRegla } from "./editor";

export const metadata = { title: "Reglas · Linguini" };

export default function Reglas() {
  return (
    <>
      <Encabezado
        titulo="Reglas"
        bajada="Si el comercio contiene el texto, el gasto toma esa categoría (y, si la regla lo dice, va a personal o compartido). Cuando dos coinciden, gana la más específica. Las que recordás desde un gasto guardan solo la categoría."
      />
      <section className="panel mb-4">
        <h2 className="titulo-panel">Nueva regla</h2>
        <NuevaRegla />
      </section>
      <Suspense fallback={<p className="text-tenue">Cargando…</p>}>
        <Lista />
      </Suspense>
    </>
  );
}

async function Lista() {
  await io(); // la base (PGlite) lee la hora: se consulta en cada request, no al prerenderizar
  return (
    <section className="panel">
      <ListaReglas reglas={await obtenerReglas()} />
    </section>
  );
}
