import { io } from "next/cache";
import { Suspense } from "react";
import { obtenerReglas } from "@/lib/repositorio";

export const metadata = { title: "Reglas · Linguini" };

export default function Reglas() {
  return (
    <>
      <h1 className="mt-6 mb-2 text-3xl font-semibold tracking-tight">Reglas</h1>
      <p className="mb-8 max-w-2xl text-sm text-tenue">
        Si el comercio contiene el texto, el gasto va a ese destino y categoría. Las nuevas se aprenden al corregir en la importación.
      </p>
      <Suspense fallback={<p className="text-tenue">Cargando…</p>}>
        <Lista />
      </Suspense>
    </>
  );
}

async function Lista() {
  await io(); // la base (PGlite) lee la hora: se consulta en cada request, no al prerenderizar
  const reglas = await obtenerReglas();
  return (
    <table className="w-full max-w-3xl text-sm">
      <thead>
        <tr className="border-b border-linea text-left text-tenue">
          <th className="py-2 font-normal">Si el comercio contiene</th>
          <th className="py-2 font-normal">Va a</th>
          <th className="py-2 font-normal">Categoría</th>
          <th className="py-2 font-normal">Origen</th>
        </tr>
      </thead>
      <tbody>
        {reglas.map((r) => (
          <tr key={r.id} className="border-b border-linea/60">
            <td className="py-2">{r.patron}{r.coincidencia === "exacto" && <span className="text-tenue"> (exacto)</span>}</td>
            <td className={`py-2 ${r.destino === "compartido" ? "text-compartido" : r.destino === "preguntar" ? "text-acento" : ""}`}>
              {r.destino === "preguntar" ? "Preguntar cada vez" : r.destino === "compartido" ? "Compartido" : "Personal"}
            </td>
            <td className="py-2">{r.categoria ?? "—"}</td>
            <td className="py-2 text-tenue">{r.origen === "aprendida" ? "Aprendida" : "Inicial"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
