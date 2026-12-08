import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
import { pesos } from "@/lib/formato";
import { totalesPorMes } from "@/lib/repositorio";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const nombreMes = (p: string) => `${MESES[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`;

export default function Inicio() {
  return (
    <>
      <h1 className="mt-6 mb-8 text-3xl font-semibold tracking-tight">Resumen</h1>
      <Suspense fallback={<p className="text-tenue">Cargando…</p>}>
        <Totales />
      </Suspense>
    </>
  );
}

async function Totales() {
  await io(); // la base (PGlite) lee la hora: se consulta en cada request, no al prerenderizar
  const meses = await totalesPorMes();
  if (!meses.length) {
    return (
      <p className="text-lg">
        Todavía no hay gastos cargados. <Link href="/importar" className="underline underline-offset-4">Importá los resúmenes del mes →</Link>
      </p>
    );
  }
  return (
    <table className="w-full max-w-3xl text-sm">
      <thead>
        <tr className="border-b border-linea text-left text-tenue">
          <th className="py-2 font-normal">Mes</th>
          <th className="py-2 text-right font-normal">Personal</th>
          <th className="py-2 text-right font-normal">Compartido</th>
          <th className="py-2 text-right font-normal">Tu parte</th>
          <th className="py-2 text-right font-normal">Total tuyo</th>
        </tr>
      </thead>
      <tbody>
        {meses.map((m) => (
          <tr key={m.periodo} className="border-b border-linea/60">
            <td className="py-3 capitalize">{nombreMes(m.periodo)}</td>
            <td className="cifra py-3 text-right">{pesos(m.personal)}</td>
            <td className="cifra py-3 text-right text-compartido">{pesos(m.compartido)}</td>
            <td className="cifra py-3 text-right text-tenue">{pesos(m.compartidoMio)}</td>
            <td className="cifra py-3 text-right font-medium">{pesos(m.personal + m.compartidoMio)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
