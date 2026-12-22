import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { Encabezado, nombreMes, plata } from "@/components/ui";
import { exigirAcceso } from "@/lib/acceso";
import { loQueViene } from "@/lib/a-futuro";
import { FormAjustes } from "./ajustes";

export const metadata = { title: "Proyección · Linguini" };

export default function Pagina() {
  return (
    <>
      <Encabezado titulo="Proyección" bajada="Cuánto te entraría, cuánto gastarías y cuánto podrías ahorrar en los próximos seis meses." />
      <Suspense fallback={<p className="text-tenue">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </>
  );
}

async function Contenido() {
  await io();
  const { proyeccion: p, ajustes } = await loQueViene(await exigirAcceso());
  const { ingreso, gasto, meses } = p;
  const max = Math.max(1, ...meses.map((m) => Math.max(m.ingreso, m.habituales + m.cuotas)));
  const porMes = ingreso ? ingreso.sueldo + ingreso.otros : 0;

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
      <div className="min-w-0 space-y-4 lg:col-span-2">
        <section className="panel">
          {ingreso ? (
            <>
              <p className="text-sm text-tenue">{p.total >= 0 ? "Podrías ahorrar" : "Te faltarían"} hasta {nombreMes(meses.at(-1)!.periodo)}</p>
              <p className={`cifra mt-1 text-4xl font-semibold tracking-tight sm:text-6xl ${p.total < 0 ? "text-acento" : ""}`}>{plata(Math.abs(p.total))}</p>
              <p className="mt-2 text-sm text-tenue">Es lo que queda si gastás como venís gastando y pagás las cuotas que ya tenés.</p>
            </>
          ) : (
            <>
              <p className="text-lg font-semibold">Falta saber cuánto te entra</p>
              <p className="mt-1.5 text-sm text-tenue">
                No hay ningún sueldo en los últimos meses. Ponelo en “Ajustar los números” o <Link href="/cargar?tipo=ingreso" className="text-marca hover:underline">cargalo como ingreso</Link> y vas a ver cuánto podrías ahorrar.
              </p>
            </>
          )}
        </section>

        <section className="panel">
          <h2 className="titulo-panel">Mes por mes</h2>
          <ul>
            {meses.map((m) => (
              <li key={m.periodo} className="fila-tabla py-3.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium first-letter:uppercase">{nombreMes(m.periodo)}</span>
                  <span className={`cifra text-lg font-semibold ${!ingreso ? "" : m.queda < 0 ? "text-acento" : "text-compartido"}`}>
                    {ingreso ? <>{m.queda < 0 ? "Faltan " : "Quedan "}{plata(Math.abs(m.queda))}</> : plata(m.habituales + m.cuotas)}
                  </span>
                </div>
                <div className="relative mt-2 h-2 overflow-hidden rounded-full bg-superficie-2">
                  {ingreso && <span className="absolute inset-y-0 left-0 rounded-full bg-compartido/35" style={{ width: `${(m.ingreso / max) * 100}%` }} />}
                  <span className="absolute inset-y-0 left-0 bg-serie-personal" style={{ width: `${(m.habituales / max) * 100}%` }} />
                  <span className="absolute inset-y-0 bg-marca" style={{ left: `${(m.habituales / max) * 100}%`, width: `${(m.cuotas / max) * 100}%` }} />
                </div>
                <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-tenue">
                  {ingreso && <Parte color="bg-compartido/60" rotulo={m.aguinaldo ? "Entra (con aguinaldo)" : "Entra"} valor={m.ingreso} />}
                  <Parte color="bg-serie-personal" rotulo="Gastos habituales" valor={m.habituales} />
                  <Parte color="bg-marca" rotulo="Cuotas" valor={m.cuotas} />
                </dl>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="min-w-0 space-y-4">
        <section className="panel">
          <h2 className="titulo-panel">Ajustar los números</h2>
          <FormAjustes ajustes={ajustes} ingreso={ingreso && !ingreso.aMano ? plata(porMes) : "Por ejemplo, $ 1.000.000"} gasto={gasto.aMano ? "" : plata(gasto.monto)} />
        </section>
        <section className="panel text-sm">
          <h2 className="titulo-panel">De dónde sale</h2>
          <ul className="space-y-3 leading-relaxed text-tenue">
            {ingreso && (
              <li>
                <strong className="font-medium text-tinta">Entra:</strong>{" "}
                {ingreso.aMano ? "lo que pusiste vos." : `tu sueldo habitual de los últimos meses (${plata(ingreso.sueldo)})${ingreso.otros > 0 ? ` más ${plata(ingreso.otros)} de otros ingresos en promedio` : ""}. No suma ingresos sin categoría.`}
              </li>
            )}
            <li>
              <strong className="font-medium text-tinta">Gastos habituales:</strong>{" "}
              {gasto.aMano ? "lo que pusiste vos." : gasto.meses.length ? `promedio de ${gasto.meses.map(nombreMes).join(", ")}, con tu parte de lo compartido y sin las cuotas.` : "todavía no hay un mes cerrado para promediar."}
              {!gasto.aMano && gasto.incompletos && " A esos meses les falta algún resumen, así que puede quedar corto."}
            </li>
            <li><strong className="font-medium text-tinta">Cuotas:</strong> tu parte de las que <Link href="/cuotas" className="text-marca hover:underline">ya debés</Link>. No cuenta las compras que hagas de acá en más.</li>
            <li>Todo está en pesos de hoy, sin inflación ni aumentos.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}

function Parte({ color, rotulo, valor }: { color: string; rotulo: string; valor: number }) {
  return (
    <div className="flex items-center gap-1.5">
      <i className={`size-2 rounded-full ${color}`} /><dt>{rotulo}</dt><dd className="cifra text-tinta">{plata(valor)}</dd>
    </div>
  );
}
