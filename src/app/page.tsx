import { CalendarClock, ChartLine, ChevronLeft, ChevronRight, Lightbulb, Plus, Repeat, Tags, Upload } from "lucide-react";
import { io } from "next/cache";
import { diaYFecha } from "@/lib/fechas";
import Link from "next/link";
import { Suspense } from "react";
import { GraficoCategorias, GraficoMeses } from "@/components/graficos";
import { ChipVariacion, plata } from "@/components/ui";
import { exigirAcceso } from "@/lib/acceso";
import { armarDashboard, FUENTES_ESPERADAS, nombreVisible, type FilaAnalisis } from "@/lib/analisis";
import { GRUPOS, type Grupo } from "@/lib/categorias";
import { apodoDelOtro } from "@/lib/config";
import { deudasPendientes } from "@/lib/deudas";
import { haberDe, type Haber } from "@/lib/haber";
import { sigueHaber } from "@/lib/medios";
import { sigueIngresos } from "@/lib/ingresos";
import { loQueViene } from "@/lib/a-futuro";
import type { ProximasCuotas } from "@/lib/cuotas";
import type { Proyeccion } from "@/lib/proyeccion";
import { contarSinCategoria, filasDeSaldo, movimientosParaAnalisis } from "@/lib/repositorio";
import { calcularSaldo } from "@/lib/saldo";
import { NOMBRES_FUENTE } from "@/lib/tipos";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const nombreMes = (p: string) => `${MESES[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`;
const fechaCorta = diaYFecha;

/** Color de cada grupo: un punto al lado del nombre, nunca el texto. */
const COLOR_GRUPO: Record<Grupo, string> = {
  fijos: "bg-serie-personal",
  esenciales: "bg-serie-compartido",
  gustos: "bg-marca",
  impuestos: "bg-acento",
  otros: "bg-tenue",
  sin: "bg-linea",
};

export default function Inicio({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<p className="mt-6 text-tenue">Cargando…</p>}>
      <Tablero searchParams={searchParams} />
    </Suspense>
  );
}

async function Tablero({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  await io(); // la base (PGlite) lee la hora: se consulta en cada request, no al prerenderizar
  const { mes } = await searchParams;
  const rol = await exigirAcceso();
  const titular = rol === "yo";
  const conIngresos = sigueIngresos(rol);
  const [filas, sinCategoria, pendientes, haber, saldo] = await Promise.all([
    movimientosParaAnalisis(rol), contarSinCategoria(rol), conIngresos ? deudasPendientes(rol) : [], sigueHaber(rol) ? haberDe(rol) : undefined,
    sigueHaber(rol) ? filasDeSaldo().then(calcularSaldo) : undefined,
  ]);
  const teDeben = pendientes.reduce((s, x) => s + x.monto, 0);
  const { cuotas, proyeccion } = await loQueViene(rol, filas);
  // la pareja carga a mano: no hay resúmenes que puedan faltar
  const d = armarDashboard(filas, typeof mes === "string" ? mes : undefined, titular ? FUENTES_ESPERADAS : []);

  if (!d) {
    return (
      <div className="panel mt-6 flex flex-col items-start gap-4 lg:mt-0">
        <h1 className="text-2xl font-semibold">Todavía no hay gastos cargados</h1>
        <p className="text-sm text-tenue">Cargá tus gastos desde el botón + y Linguini arma el resto.</p>
        <div className="flex flex-wrap gap-2">
          <Link href="/cargar" className="btn"><Plus className="size-4" />Cargar un gasto</Link>
          {haber !== undefined && <Link href="/haber" className="btn-sec">Ver tu Haber</Link>}
        </div>
      </div>
    );
  }

  const i = d.meses.findIndex((m) => m.periodo === d.periodo);
  const anterior = d.meses[i - 1]?.periodo;
  const siguiente = d.meses[i + 1]?.periodo;
  const grupos: Grupo[] = ["fijos", "esenciales", "gustos", "impuestos", "otros", "sin"];
  const maxGrupo = Math.max(1, ...grupos.map((g) => d.grupos[g].actual));

  return (
    <div className="space-y-4">
      {/* Mes */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
        <div className="flex items-center gap-1">
          <FlechaMes href={anterior && `/?mes=${anterior}`} etiqueta="Mes anterior"><ChevronLeft className="size-5" /></FlechaMes>
          <h1 className="min-w-44 text-center text-xl font-semibold capitalize tracking-tight sm:text-2xl">{nombreMes(d.periodo)}</h1>
          <FlechaMes href={siguiente && `/?mes=${siguiente}`} etiqueta="Mes siguiente"><ChevronRight className="size-5" /></FlechaMes>
        </div>
        {titular
          ? <Link href="/importar" className="btn-sec"><Upload className="size-4" />Importar</Link>
          : <Link href="/cargar" className="btn-sec"><Plus className="size-4" />Cargar</Link>}
      </div>

      {(d.mes.faltan.length > 0 || sinCategoria > 0) && (
        <div className="flex flex-wrap gap-2">
          {d.mes.faltan.length > 0 && (
            <Link href="/importar" className="chip bg-acento/15 py-1.5 text-acento hover:bg-acento/25">
              <Upload className="size-3.5" />Mes incompleto: falta {d.mes.faltan.map((f) => NOMBRES_FUENTE[f]).join(" y ")}
            </Link>
          )}
          {sinCategoria > 0 && (
            <Link href="/movimientos?mes=todos&sin=1" className="chip bg-marca/15 py-1.5 text-marca hover:bg-marca/25">
              <Tags className="size-3.5" />{sinCategoria} gasto{sinCategoria === 1 ? "" : "s"} sin categoría · clasificar
            </Link>
          )}
        </div>
      )}

      {haber !== undefined && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <PanelHaber h={haber} />
          {/* el saldo se guarda desde el titular: se da vuelta para la pareja */}
          {saldo && <PanelCuenta otro={apodoDelOtro(rol)} ars={titular ? saldo.ars : -saldo.ars} usd={titular ? saldo.usd : -saldo.usd} />}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Número principal */}
        <section className="panel min-w-0 lg:col-span-2">
          <p className="text-sm text-tenue">Gastaste</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="cifra text-4xl font-semibold tracking-tight sm:text-6xl">{plata(d.total.actual)}</p>
            <ChipVariacion variacion={d.total.variacion} grande />
          </div>
          {d.total.promedio !== null && <p className="mt-2 text-sm text-tenue">Tu promedio es {plata(d.total.promedio)} por mes.</p>}
          <dl className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Dato color="bg-serie-personal" rotulo="Personal" valor={plata(d.mes.personal)} />
            <Dato color="bg-serie-compartido" rotulo="Tu parte de lo compartido" valor={plata(d.mes.compartidoMio)} extra={`de ${plata(d.mes.compartidoTotal)}`} />
            {conIngresos && d.mes.ingresos > 0 && <Dato color="bg-compartido" rotulo="Entró" valor={plata(d.mes.ingresos)} href={`/ingresos?mes=${d.periodo}`} />}
            {conIngresos && teDeben > 0 && (
              <Dato color="bg-acento" rotulo="Te deben" valor={plata(teDeben)} extra={[...new Set(pendientes.map((x) => x.quien))].slice(0, 3).join(", ")} href="/ingresos" />
            )}
            {d.mes.ahorro !== 0 && (
              <Dato color="bg-marca" rotulo={d.mes.ahorro >= 0 ? "Apartaste para ahorro" : "Sacaste de ahorros"} valor={plata(Math.abs(d.mes.ahorro))}
                extra={detalleAhorro(filas.filter((f) => f.periodo === d.periodo && f.tipo === "ahorro"), d.mes.ahorro)} />
            )}
          </dl>
        </section>

        {/* Grupos */}
        <section className="panel min-w-0">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">En qué se fue</h2>
            <Link href="/reglas#grupos" className="text-xs font-medium text-marca hover:underline">Cambiar grupos</Link>
          </div>
          <ul className="space-y-4">
            {grupos.filter((g) => (g !== "otros" && g !== "sin") || d.grupos[g].actual > 0).map((g) => (
              <li key={g}>
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-2"><i className={`size-2 rounded-full ${COLOR_GRUPO[g]}`} />{GRUPOS[g]}</span>
                  <span className="flex items-center gap-2">
                    <span className="cifra font-medium">{plata(d.grupos[g].actual)}</span>
                    {g !== "sin" && <ChipVariacion variacion={d.grupos[g].variacion} />}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 rounded-full bg-superficie-2">
                  <div className={`h-full rounded-full ${COLOR_GRUPO[g]}`} style={{ width: `${(d.grupos[g].actual / maxGrupo) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>

        {cuotas.meses.length > 0 && <PanelCuotas cuotas={cuotas} />}

        <PanelProyeccion p={proyeccion} />

        {/* Evolución */}
        <section className="panel min-w-0 lg:col-span-2">
          <h2 className="titulo-panel">Mes a mes</h2>
          <GraficoMeses
            meses={d.meses.slice(-12).map((m) => ({ periodo: m.periodo, personal: m.personal, compartidoMio: m.compartidoMio, faltan: m.faltan }))}
            seleccionado={d.periodo}
          />
        </section>

        {/* Sugerencias */}
        <section className="panel min-w-0">
          <h2 className="titulo-panel">Para ahorrar</h2>
          {d.sugerencias.length === 0 ? (
            <p className="text-sm text-tenue">Nada fuera de lo común este mes.</p>
          ) : (
            <ol className="space-y-4">
              {d.sugerencias.map((s) => (
                <li key={s.titulo} className="flex gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-acento/15 text-acento"><Lightbulb className="size-4" /></span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{s.titulo}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-tenue">{s.detalle}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Categorías */}
        <section className="panel min-w-0 lg:col-span-2">
          <h2 className="titulo-panel">Por categoría</h2>
          <GraficoCategorias categorias={d.categorias} />
        </section>

        {/* Recurrentes */}
        <section className="panel min-w-0">
          <h2 className="titulo-panel flex items-center gap-2"><Repeat className="size-4 text-marca" />Se repiten todos los meses</h2>
          <ul className="text-sm">
            {d.recurrentes.slice(0, 8).map((r) => (
              <li key={r.comercio} className="fila-tabla flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate">{r.descripcion}</span>
                  <span className="block text-xs text-tenue">{r.categoria}</span>
                </span>
                <span className="cifra">{plata(r.mensual)}</span>
              </li>
            ))}
          </ul>
          {d.recurrentes.length > 0 && (
            <p className="mt-3 flex justify-between rounded-xl bg-superficie-2 px-3 py-2.5 text-sm">
              <span className="text-tenue">Por mes</span>
              <span className="cifra font-semibold">{plata(d.recurrentes.reduce((s, r) => s + r.mensual, 0))}</span>
            </p>
          )}
        </section>

        {/* Comercios */}
        <section className="panel min-w-0">
          <h2 className="titulo-panel">Dónde más gastaste</h2>
          <ol className="text-sm">
            {d.comercios.map((c, n) => (
              <li key={c.comercio} className="fila-tabla flex items-center gap-3 py-2.5">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-superficie-2 text-xs text-tenue">{n + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{c.descripcion}</span>
                  {c.veces > 1 && <span className="block text-xs text-tenue">{c.veces} veces</span>}
                </span>
                <span className="cifra">{plata(c.total)}</span>
              </li>
            ))}
          </ol>
        </section>

        {/* Últimos */}
        <section className="panel min-w-0 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Últimos gastos</h2>
            <Link href={`/personales?mes=${d.periodo}`} className="text-xs font-medium text-marca hover:underline">Ver todos</Link>
          </div>
          <ul className="text-sm">
            {d.ultimos.map((f, n) => (
              <li key={`${f.fecha}-${n}`} className="fila-tabla flex items-center gap-3 py-2.5">
                <span className="cifra w-[4.5rem] shrink-0 text-xs text-tenue">{fechaCorta(f.fecha)}</span>
                <span className="min-w-0 flex-1 truncate">{nombreVisible(f.comercio)}</span>
                {f.destino === "compartido" ? (
                  <span className="chip bg-compartido/15 text-compartido">Compartido</span>
                ) : (
                  <span className="hidden text-xs text-tenue sm:inline">{f.categoria}</span>
                )}
                <span className="cifra w-24 text-right">{plata(f.montoArs)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

/** De dónde sale lo apartado (o sacado): los dos movimientos más grandes para ese lado, y cuántos más hubo. */
function detalleAhorro(movs: FilaAnalisis[], neto: number): string {
  const nombres = [...new Set(movs.filter((f) => Math.sign(f.montoArs) === Math.sign(neto))
    .sort((a, b) => Math.abs(b.montoArs) - Math.abs(a.montoArs)).map((f) => f.descripcion))];
  const resto = nombres.length - 2;
  return nombres.slice(0, 2).join(", ") + (resto > 0 ? ` y ${resto} más` : "");
}

/** Cuánto tiene y cuánto debe hoy (no depende del mes elegido). */
function PanelHaber({ h }: { h: Haber | null }) {
  return (
    <Link href="/haber" className="panel flex flex-wrap items-center justify-between gap-x-8 gap-y-3 transition hover:bg-superficie-2">
      {h ? (
        <>
          <span>
            <span className="block text-sm text-tenue">Total de haber</span>
            <span className="cifra text-2xl font-semibold">{plata(h.total)}</span>
          </span>
          <span className="grid w-full gap-1.5 text-sm sm:w-auto sm:min-w-64">
            {([["Efectivo", h.efectivo], ["Mercado Pago", h.mercadopago], [h.credito < 0 ? "Crédito a favor" : "Crédito que debés", Math.abs(h.credito)]] as const).map(([t, n], i) => (
              <span key={t} className="flex justify-between gap-6">
                <span className="text-tenue">{t}</span><span className={`cifra font-medium ${i === 2 && h.credito > 0 ? "text-acento" : ""}`}>{plata(n)}</span>
              </span>
            ))}
          </span>
          {h.sinMedio.length > 0 && <span className="chip bg-marca/15 py-1 text-marca">{h.sinMedio.length} sin decir con qué fue</span>}
        </>
      ) : (
        <>
          <span className="text-sm"><span className="block font-semibold">Haber</span><span className="text-tenue">Poné cuánto tenés y Linguini lleva la cuenta.</span></span>
          <ChevronRight className="size-5 text-tenue" />
        </>
      )}
    </Link>
  );
}

/** La cuenta entre los dos, contada desde quien mira: positivo, le deben. */
function PanelCuenta({ otro, ars, usd }: { otro: string; ars: number; usd: number }) {
  // se redondea el valor absoluto, igual que en Compartidos: los dos ven la misma cifra
  const pesos = Math.sign(ars) * Math.round(Math.abs(ars));
  const dolares = (Math.sign(usd) * Math.round(Math.abs(usd) * 100)) / 100;
  const frase = (n: number) => (n > 0 ? `${otro} te debe` : `Le debés a ${otro}`);
  const color = (n: number) => (n > 0 ? "text-compartido" : "text-acento");
  return (
    <Link href="/compartido" className="panel flex flex-wrap items-center justify-between gap-x-8 gap-y-3 transition hover:bg-superficie-2">
      <span>
        <span className="block text-sm text-tenue">{pesos !== 0 ? frase(pesos) : dolares !== 0 ? frase(dolares) : `Cuenta con ${otro}`}</span>
        {pesos !== 0 && <span className={`cifra block text-2xl font-semibold ${color(pesos)}`}>{plata(Math.abs(pesos))}</span>}
        {pesos !== 0 && dolares !== 0 && <span className="mt-1 block text-sm text-tenue">y {frase(dolares).replace(/^L/, "l")}</span>}
        {dolares !== 0 && <span className={`cifra block font-semibold ${pesos === 0 ? "text-2xl" : ""} ${color(dolares)}`}>{plata(Math.abs(dolares), "USD")}</span>}
        {pesos === 0 && dolares === 0 && <span className="block text-2xl font-semibold">Están a mano</span>}
      </span>
      <span className="flex items-center gap-1 text-xs font-medium text-marca">Ver Compartidos<ChevronRight className="size-4" /></span>
    </Link>
  );
}

/** Lo que ya está comprometido en cuotas, los próximos tres meses. */
function PanelCuotas({ cuotas }: { cuotas: ProximasCuotas }) {
  return (
    <section className="panel min-w-0 lg:col-span-3">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><CalendarClock className="size-4 text-marca" />Cuotas que se vienen</h2>
        <Link href="/cuotas" className="text-xs font-medium text-marca hover:underline">Ver todas</Link>
      </div>
      <ul className="grid grid-cols-1 gap-x-8 sm:grid-cols-3">
        {cuotas.meses.slice(0, 3).map((m) => (
          <li key={m.periodo} className="fila-tabla flex items-baseline justify-between gap-3 py-2.5 sm:block sm:border-0 sm:py-0">
            <span className="inline-block text-sm text-tenue first-letter:uppercase">{nombreMes(m.periodo)}</span>
            <span className="cifra text-lg font-semibold sm:mt-1 sm:!block sm:text-2xl">{plata(m.total)}</span>
          </li>
        ))}
      </ul>
      {cuotas.meses.length > 3 && <p className="mt-3 text-sm text-tenue">En total debés {plata(cuotas.total)}, hasta {nombreMes(cuotas.meses.at(-1)!.periodo)}.</p>}
    </section>
  );
}

/** Cuánto quedaría los próximos tres meses. */
function PanelProyeccion({ p }: { p: Proyeccion }) {
  return (
    <section className="panel min-w-0 lg:col-span-3">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><ChartLine className="size-4 text-marca" />{p.ingreso ? "Cuánto podrías ahorrar" : "Proyección"}</h2>
        <Link href="/proyeccion" className="text-xs font-medium text-marca hover:underline">Ver detalle</Link>
      </div>
      {p.ingreso ? (
        <ul className="grid grid-cols-1 gap-x-8 sm:grid-cols-3">
          {p.meses.slice(0, 3).map((m) => (
            <li key={m.periodo} className="fila-tabla flex items-baseline justify-between gap-3 py-2.5 sm:block sm:border-0 sm:py-0">
              <span className="inline-block text-sm text-tenue first-letter:uppercase">{nombreMes(m.periodo)}</span>
              <span className={`cifra text-lg font-semibold sm:mt-1 sm:!block sm:text-2xl ${m.queda < 0 ? "text-acento" : ""}`}>{plata(m.queda)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-tenue">Poné cuánto te entra por mes y Linguini calcula cuánto podrías ahorrar.</p>
      )}
    </section>
  );
}

function FlechaMes({ href, etiqueta, children }: { href?: string; etiqueta: string; children: React.ReactNode }) {
  return href ? (
    <Link href={href} aria-label={etiqueta} className="grid size-9 place-items-center rounded-full bg-superficie text-tenue hover:bg-superficie-2 hover:text-tinta">{children}</Link>
  ) : (
    <span className="grid size-9 place-items-center rounded-full text-tenue/30">{children}</span>
  );
}

function Dato({ color, rotulo, valor, extra, href }: { color: string; rotulo: string; valor: string; extra?: string; href?: string }) {
  const contenido = (
    <>
      <dt className="flex items-center gap-2 text-xs text-tenue"><i className={`size-2 rounded-full ${color}`} />{rotulo}</dt>
      <dd className="cifra mt-1 text-lg font-semibold">{valor}</dd>
      {extra && <dd className="line-clamp-2 text-xs text-tenue">{extra}</dd>}
    </>
  );
  return (
    <div className={`relative rounded-xl bg-superficie-2 px-4 py-3 ${href ? "transition hover:bg-linea" : ""}`}>
      {contenido}
      {href && <Link href={href} aria-label={`Ver: ${rotulo}`} className="absolute inset-0 rounded-xl" />}
    </div>
  );
}
