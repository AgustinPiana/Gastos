import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { GraficoCategorias, GraficoMeses } from "@/components/graficos";
import { armarDashboard, nombreVisible, type Comparacion } from "@/lib/analisis";
import { GRUPOS, type Grupo } from "@/lib/categorias";
import { movimientosParaAnalisis } from "@/lib/repositorio";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const nombreMes = (p: string) => `${MESES[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`;
const plata = (n: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);
const fechaCorta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const NOMBRES_FUENTE: Record<string, string> = { mercadopago: "Mercado Pago", santander: "Santander", macro: "Macro" };

export default function Inicio({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<p className="mt-6 text-tenue">Cargando…</p>}>
      <Tablero searchParams={searchParams} />
    </Suspense>
  );
}

/** "+12 % contra tu promedio" — subir el gasto es lo que hay que mirar, así que va en el color de acento. */
function Variacion({ c, corta = false }: { c: Comparacion; corta?: boolean }) {
  if (c.variacion === null || c.promedio === null) return <span className="text-tenue">sin meses para comparar</span>;
  const v = Math.round(c.variacion * 100);
  const texto = v === 0 ? "igual que" : `${v > 0 ? "+" : ""}${v} %`;
  return (
    <span className={v > 5 ? "text-acento" : "text-tenue"}>
      {texto}
      {!corta && <span className="text-tenue"> contra tu promedio de {plata(c.promedio)}</span>}
    </span>
  );
}

async function Tablero({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  await io(); // la base (PGlite) lee la hora: se consulta en cada request, no al prerenderizar
  const { mes } = await searchParams;
  const d = armarDashboard(await movimientosParaAnalisis(), typeof mes === "string" ? mes : undefined);

  if (!d) {
    return (
      <p className="mt-10 text-lg">
        Todavía no hay gastos cargados. <Link href="/importar" className="underline underline-offset-4">Importá los resúmenes del mes →</Link>
      </p>
    );
  }

  const i = d.meses.findIndex((m) => m.periodo === d.periodo);
  const anterior = d.meses[i - 1]?.periodo;
  const siguiente = d.meses[i + 1]?.periodo;
  const grupos: Grupo[] = ["fijos", "esenciales", "gustos", "impuestos", "otros"];

  return (
    <div className="space-y-16">
      {/* Mes y número principal */}
      <section className="mt-6">
        <div className="flex items-baseline gap-4 text-sm text-tenue">
          {anterior ? <Link href={`/?mes=${anterior}`} className="hover:text-tinta" aria-label="Mes anterior">←</Link> : <span className="opacity-30">←</span>}
          <h1 className="text-xl font-semibold capitalize tracking-tight text-tinta">{nombreMes(d.periodo)}</h1>
          {siguiente ? <Link href={`/?mes=${siguiente}`} className="hover:text-tinta" aria-label="Mes siguiente">→</Link> : <span className="opacity-30">→</span>}
        </div>
        {d.mes.faltan.length > 0 && (
          <p className="mt-2 text-sm text-acento">
            Mes incompleto: falta {d.mes.faltan.map((f) => NOMBRES_FUENTE[f]).join(" y ")}.{" "}
            <Link href="/importar" className="underline underline-offset-4">Importar</Link>
          </p>
        )}

        <p className="mt-6 text-sm text-tenue">Gastaste</p>
        <p className="cifra text-5xl font-semibold tracking-tight">{plata(d.total.actual)}</p>
        <p className="mt-2 text-sm"><Variacion c={d.total} /></p>

        <dl className="mt-8 flex flex-wrap gap-x-12 gap-y-4 text-sm">
          <div>
            <dt className="text-tenue">Personal</dt>
            <dd className="cifra text-lg">{plata(d.mes.personal)}</dd>
          </div>
          <div>
            <dt className="text-tenue">Tu parte de lo compartido</dt>
            <dd className="cifra text-lg">{plata(d.mes.compartidoMio)} <span className="text-sm text-tenue">de {plata(d.mes.compartidoTotal)}</span></dd>
          </div>
          <div>
            <dt className="text-tenue">{d.mes.ahorro >= 0 ? "Ahorraste" : "Sacaste de ahorros"}</dt>
            <dd className="cifra text-lg">{plata(Math.abs(d.mes.ahorro))}</dd>
          </div>
        </dl>
      </section>

      {/* Fijos, esenciales, gustos */}
      <section>
        <h2 className="mb-4 text-sm font-medium">En qué se fue</h2>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-6 border-t border-linea pt-4 sm:grid-cols-5">
          {grupos.filter((g) => g !== "otros" || d.grupos.otros.actual > 0).map((g) => (
            <div key={g}>
              <dt className="text-sm text-tenue">{GRUPOS[g]}</dt>
              <dd className="cifra text-xl">{plata(d.grupos[g].actual)}</dd>
              <dd className="text-xs"><Variacion c={d.grupos[g]} corta /></dd>
            </div>
          ))}
        </dl>
        {d.grupos.otros.actual > 0 && (
          <p className="mt-3 text-xs text-tenue">
            “Sin categoría” son gastos que quedaron en Otros: clasificarlos mejora la comparación.
          </p>
        )}
      </section>

      {/* Evolución */}
      <section>
        <h2 className="mb-6 text-sm font-medium">Mes a mes</h2>
        <GraficoMeses
          meses={d.meses.slice(-12).map((m) => ({ periodo: m.periodo, personal: m.personal, compartidoMio: m.compartidoMio, faltan: m.faltan }))}
          seleccionado={d.periodo}
        />
      </section>

      {/* Categorías + sugerencias */}
      <section className="grid grid-cols-1 gap-16 lg:grid-cols-[3fr_2fr]">
        <div className="min-w-0">
          <h2 className="mb-4 text-sm font-medium">Por categoría</h2>
          <GraficoCategorias categorias={d.categorias} />
        </div>
        <div className="min-w-0">
          <h2 className="mb-4 text-sm font-medium">Para ahorrar</h2>
          {d.sugerencias.length === 0 ? (
            <p className="text-sm text-tenue">Nada fuera de lo común este mes.</p>
          ) : (
            <ol className="space-y-5">
              {d.sugerencias.map((s) => (
                <li key={s.titulo} className="border-l-2 border-acento pl-4">
                  <p className="font-medium">{s.titulo}</p>
                  <p className="mt-1 text-sm text-tenue">{s.detalle}</p>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>

      {/* Comercios + recurrentes */}
      <section className="grid grid-cols-1 gap-16 lg:grid-cols-2">
        <div className="min-w-0">
          <h2 className="mb-4 text-sm font-medium">Dónde más gastaste</h2>
          <table className="w-full text-sm">
            <tbody>
              {d.comercios.map((c) => (
                <tr key={c.comercio} className="border-b border-linea/60">
                  <td className="py-2">{c.descripcion}</td>
                  <td className="py-2 text-right text-tenue">{c.veces > 1 ? `${c.veces} veces` : ""}</td>
                  <td className="cifra py-2 pl-4 text-right">{plata(c.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="min-w-0">
          <h2 className="mb-1 text-sm font-medium">Se repiten todos los meses</h2>
          <p className="mb-3 text-xs text-tenue">Mismo comercio y monto parecido en al menos 2 de los últimos 4 meses. Lo que te toca a vos, por mes.</p>
          <table className="w-full text-sm">
            <tbody>
              {d.recurrentes.slice(0, 10).map((r) => (
                <tr key={r.comercio} className="border-b border-linea/60">
                  <td className="py-2">{r.descripcion}</td>
                  <td className="py-2 text-right text-tenue">{r.categoria}</td>
                  <td className="cifra py-2 pl-4 text-right">{plata(r.mensual)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {d.recurrentes.length > 0 && (
            <p className="mt-3 text-sm">
              Suman <span className="cifra font-medium">{plata(d.recurrentes.reduce((s, r) => s + r.mensual, 0))}</span> por mes.
            </p>
          )}
        </div>
      </section>

      {/* Últimos */}
      <section>
        <h2 className="mb-4 text-sm font-medium">Últimos gastos</h2>
        <table className="w-full max-w-3xl text-sm">
          <tbody>
            {d.ultimos.map((f, n) => (
              <tr key={`${f.fecha}-${n}`} className="border-b border-linea/60">
                <td className="cifra py-2 pr-4 text-tenue">{fechaCorta(f.fecha)}</td>
                <td className="py-2">{nombreVisible(f.comercio)}</td>
                <td className={`py-2 text-xs ${f.destino === "compartido" ? "text-compartido" : "text-tenue"}`}>
                  {f.destino === "compartido" ? "Compartido" : f.categoria}
                </td>
                <td className="cifra py-2 pl-4 text-right">{plata(f.montoArs)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
