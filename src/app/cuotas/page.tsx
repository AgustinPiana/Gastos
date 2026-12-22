import { Upload } from "lucide-react";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { Encabezado, nombreMes, plata } from "@/components/ui";
import { exigirAcceso } from "@/lib/acceso";
import { loQueViene } from "@/lib/a-futuro";
import { apodoDelOtro } from "@/lib/config";
import { sumarMeses, type CompraEnCuotas, type CuotaFutura } from "@/lib/cuotas";
import { hoyAR } from "@/lib/manual";
import { NOMBRES_FUENTE } from "@/lib/tipos";
import { BorrarCuotas, CargarCuotas } from "./formulario";

export const metadata = { title: "Cuotas · Linguini" };

export default function Cuotas() {
  return (
    <>
      <Encabezado titulo="Cuotas que se vienen" bajada="Lo que ya se compró en cuotas y te falta pagar en los próximos meses." />
      <Suspense fallback={<p className="text-tenue">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </>
  );
}

async function Contenido() {
  await io();
  const rol = await exigirAcceso();
  const titular = rol === "yo";
  const otro = apodoDelOtro(rol);
  const hoy = hoyAR().slice(0, 7);
  const { cuotas: c } = await loQueViene(rol);
  const cargar = (
    <CargarCuotas otro={otro} titular={titular} abierto={!c.meses.length}
      meses={Array.from({ length: 13 }, (_, i) => sumarMeses(hoy, i)).map((p) => [p, nombreMes(p)])} />
  );
  const detalle = (q: CuotaFutura | CompraEnCuotas) =>
    q.deOtro ? `la paga ${otro}, esta es tu parte` : `${q.fuente === "manual" ? "cargada a mano" : NOMBRES_FUENTE[q.fuente]}${q.compartido ? " · compartida" : ""}`;
  // un resumen por mes: si el último es de antes del mes pasado, la cuenta está vieja
  const viejos = c.resumenes.filter((r) => r.periodo < sumarMeses(hoy, -1));

  if (!c.meses.length) {
    return (
      <div className="space-y-4">
        <div className="panel flex flex-col items-start gap-4">
          <p className="text-sm text-tenue">
            {titular && !c.resumenes.length ? "Las de Santander y Macro salen solas de los resúmenes. Las demás, cargalas acá abajo." : "No te queda ninguna cuota por pagar."}
          </p>
          {titular && <Link href="/importar" className="btn-sec"><Upload className="size-4" />Importar un resumen</Link>}
        </div>
        {cargar}
      </div>
    );
  }

  const max = Math.max(...c.meses.map((m) => m.total));
  const proximo = c.meses[0];
  const distinta = Math.abs(c.total - c.tuParte) > 1;

  return (
    <div className="space-y-4">
      <section className="panel">
        <p className="text-sm text-tenue">En {nombreMes(proximo.periodo)} pagás</p>
        <p className="cifra mt-1 text-4xl font-semibold tracking-tight sm:text-6xl">{plata(proximo.total)}</p>
        <p className="mt-2 text-sm text-tenue">
          En total te quedan {plata(c.total)} en cuotas, hasta {nombreMes(c.meses.at(-1)!.periodo)}.
          {distinta && ` De eso, tu parte son ${plata(c.tuParte)}.`}
        </p>
      </section>

      {viejos.length > 0 && (
        <Link href="/importar" className="chip bg-acento/15 py-1.5 text-acento hover:bg-acento/25">
          <Upload className="size-3.5" />Falta el último resumen de {viejos.map((r) => NOMBRES_FUENTE[r.fuente]).join(" y ")}
        </Link>
      )}

      {cargar}

      <section className="panel">
        <h2 className="titulo-panel">Mes por mes</h2>
        <ul>
          {c.meses.map((m, i) => (
            <li key={m.periodo} className="fila-tabla">
              <details open={i === 0} className="group py-3">
                <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="font-medium first-letter:uppercase">{nombreMes(m.periodo)}</span>
                    <span className="cifra text-lg font-semibold">{plata(m.total)}</span>
                  </span>
                  <span className="mt-2 block h-1.5 rounded-full bg-superficie-2">
                    <span className="block h-full rounded-full bg-serie-personal" style={{ width: `${(m.total / max) * 100}%` }} />
                  </span>
                  <span className="mt-1.5 block text-xs text-tenue">
                    {m.cuotas.length} cuota{m.cuotas.length === 1 ? "" : "s"}
                    {Math.abs(m.total - m.tuParte) > 1 && ` · tu parte ${plata(m.tuParte)}`}
                  </span>
                </summary>
                <ul className="mt-3 text-sm">
                  {m.cuotas.map((q) => (
                    <li key={q.id} className="flex items-center gap-3 py-2">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{q.nombre}</span>
                        <span className="block text-xs text-tenue">
                          Cuota {q.numero} de {q.total} · {detalle(q)}
                        </span>
                      </span>
                      <span className="cifra">{plata(q.monto)}</span>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <h2 className="titulo-panel">Cuándo terminás de pagar cada compra</h2>
        <ul className="text-sm">
          {c.compras.map((x) => (
            <li key={x.id} className="fila-tabla flex items-center gap-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate">{x.nombre}</span>
                <span className="block text-xs text-tenue">{x.faltan === 1 ? "Falta 1 cuota" : `Faltan ${x.faltan} cuotas`} · termina en {nombreMes(x.ultima)}{x.deOtro && ` · ${detalle(x)}`}</span>
              </span>
              <span className="cifra">{plata(x.resta)}</span>
              {x.fuente === "manual" && !x.deOtro && <BorrarCuotas id={Number(x.id.split(":")[1])} nombre={x.nombre} />}
            </li>
          ))}
        </ul>
      </section>

      {c.resumenes.length > 0 && <p className="text-xs text-tenue">
        Calculado con {c.resumenes.map((r) => `${NOMBRES_FUENTE[r.fuente]} de ${nombreMes(r.periodo)}`).join(" y ")}. No incluye compras hechas después de esos resúmenes.
      </p>}
    </div>
  );
}
