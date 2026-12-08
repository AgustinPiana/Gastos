import { io } from "next/cache";
import { Suspense } from "react";
import { obtenerReglas } from "@/lib/repositorio";
import { ListaReglas, NuevaRegla } from "./editor";

export const metadata = { title: "Reglas · Linguini" };

export default function Reglas() {
  return (
    <>
      <h1 className="mt-6 mb-2 text-3xl font-semibold tracking-tight">Reglas</h1>
      <p className="mb-8 max-w-2xl text-sm text-tenue">
        Si el comercio contiene el texto, el gasto va a ese destino y categoría. Cuando dos reglas coinciden, gana la más específica.
        También se aprenden solas al corregir en la importación.
      </p>
      <section className="mb-12">
        <h2 className="mb-3 text-sm font-medium">Nueva regla</h2>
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
  return <ListaReglas reglas={await obtenerReglas()} />;
}
