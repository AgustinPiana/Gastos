import { HandCoins, Plus } from "lucide-react";
import { io } from "next/cache";
import { diaYFecha } from "@/lib/fechas";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Encabezado, nombreMes, plata, SelectorMes } from "@/components/ui";
import { exigirAcceso } from "@/lib/acceso";
import { deudasCobradasEn, deudasPendientes, ingresosDelMes, periodosDeIngresos, sugerirCobros } from "@/lib/deudas";
import { DEVOLUCION, sigueIngresos } from "@/lib/ingresos";
import { hoyAR } from "@/lib/manual";
import { sigueHaber } from "@/lib/medios";
import { NOMBRES_FUENTE, type Fuente } from "@/lib/tipos";
import { FilaDeuda, FilaIngreso } from "./filas";

export const metadata = { title: "Ingresos · Linguini" };

export default function Ingresos({ searchParams }: PageProps<"/ingresos">) {
  return (
    <>
      <Encabezado titulo="Ingresos" bajada="Lo que entra y lo que te deben.">
        <Link href="/cargar?tipo=ingreso" className="btn"><Plus className="size-4" strokeWidth={2.5} />Cargar ingreso</Link>
      </Encabezado>
      <Suspense fallback={<p className="text-tenue">Cargando…</p>}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const fechaCorta = diaYFecha;

async function Contenido({ searchParams }: Pick<PageProps<"/ingresos">, "searchParams">) {
  await io();
  const rol = await exigirAcceso();
  if (!sigueIngresos(rol)) redirect("/");
  const { mes } = await searchParams;

  const actual = hoyAR().slice(0, 7);
  const periodos = [...new Set([actual, ...(await periodosDeIngresos(rol))])].sort().reverse();
  const periodo = typeof mes === "string" && periodos.includes(mes) ? mes : periodos[0];
  const [pendientes, ingresos, cobradas] = await Promise.all([deudasPendientes(rol), ingresosDelMes(rol, periodo), deudasCobradasEn(rol, periodo)]);
  const sugerencias = await sugerirCobros(rol, pendientes);

  const teDeben = pendientes.reduce((s, d) => s + d.monto, 0);
  const entro = ingresos.filter((i) => i.categoria !== DEVOLUCION).reduce((s, i) => s + i.monto, 0);
  const devuelto = cobradas.reduce((s, d) => s + d.monto, 0);

  return (
    <div className="space-y-4">
      <section className="panel">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="flex items-center gap-2 font-semibold"><HandCoins className="size-5 text-acento" />Te deben</h2>
          {teDeben > 0 && <p className="cifra text-2xl font-semibold">{plata(teDeben)}</p>}
        </div>
        {pendientes.length === 0 ? (
          <p className="mt-2 text-sm text-tenue">
            Nadie te debe nada. Cuando pagues algo por otros, tocá <HandCoins className="inline size-3.5" /> en el gasto (en Personales) y anotá quiénes te deben.
          </p>
        ) : (
          <ul className="mt-3">
            {pendientes.map((d) => {
              const s = sugerencias.get(d.id);
              return (
                <FilaDeuda
                  key={d.id} id={d.id} quien={d.quien} monto={d.monto} gasto={d.gasto} fecha={fechaCorta(d.fecha)} preguntarMedio={sigueHaber(rol)}
                  sugerencia={s ? { id: s.id, texto: `${s.nota || s.descripcion} del ${fechaCorta(s.fecha)}` } : null}
                />
              );
            })}
          </ul>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <SelectorMes periodos={periodos} actual={periodo} href={(p) => `/ingresos?mes=${p}`} />
      </div>

      <section className="panel">
        <p className="text-sm text-tenue">Entró en {nombreMes(periodo)}</p>
        <p className="cifra mt-1 text-4xl font-semibold tracking-tight">{plata(entro)}</p>
        {devuelto > 0 && <p className="mt-2 text-sm text-tenue">Además te devolvieron {plata(devuelto)} de lo que te debían (no suma: ya estaba descontado de tus gastos).</p>}

        {ingresos.length === 0 && cobradas.length === 0 ? (
          <p className="mt-5 text-sm text-tenue">
            No hay ingresos este mes. Entran solos al importar Mercado Pago, o <Link href="/cargar?tipo=ingreso" className="text-marca hover:underline">cargalos a mano</Link>.
          </p>
        ) : (
          <ul className="mt-5">
            {ingresos.map((i) => (
              <FilaIngreso
                key={`${i.id}|${i.categoria}`} id={i.id} fecha={fechaCorta(i.fecha)} nombre={i.nota || i.descripcion}
                medio={NOMBRES_FUENTE[i.fuente as Fuente] ?? i.fuente} categoria={i.categoria} monto={i.monto}
                saldaA={i.saldaA}
              />
            ))}
            {cobradas.filter((d) => !d.cobroId).map((d) => (
              <li key={`d${d.id}`} className="fila-tabla flex items-center gap-3 py-3 text-sm">
                <span className="cifra w-[4.5rem] shrink-0 text-xs text-tenue">{fechaCorta(d.cobradaEl!)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{d.quien} te pagó</span>
                  <span className="block text-xs text-tenue">Devolución · {d.gasto} · marcado a mano</span>
                </span>
                <span className="cifra text-tenue">{plata(d.monto)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
