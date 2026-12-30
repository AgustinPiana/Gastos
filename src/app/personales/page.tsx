import { Plus } from "lucide-react";
import { io } from "next/cache";
import { FilasQueQuedan } from "@/components/filas-que-quedan";
import Link from "next/link";
import { Suspense } from "react";
import { Filtros } from "@/components/filtros";
import { Encabezado, plata, SelectorMes } from "@/components/ui";
import { exigirAcceso } from "@/lib/acceso";
import { categoriasPara, GRUPOS, grupoDe, LISTA_CATEGORIAS, SIN_CATEGORIA, type Grupo } from "@/lib/categorias";
import { gruposDeCategorias } from "@/lib/grupos";
import { hoyAR } from "@/lib/manual";
import { coincide, esIntermediario, nombreDeGasto } from "@/lib/nombres";
import { deudasDeGastos } from "@/lib/deudas";
import { sigueIngresos } from "@/lib/ingresos";
import { gastosPersonales, periodosDe, puestoEnCompartidos } from "@/lib/repositorio";
import { NOMBRES_FUENTE } from "@/lib/tipos";
import { COLOR_GRUPO, FilaGasto } from "./fila";

export const metadata = { title: "Personales · Linguini" };

export default function Personales({ searchParams }: PageProps<"/personales">) {
  return (
    <>
      <Encabezado titulo="Gastos personales" bajada="Todo lo tuyo del mes. Tocá la categoría para cambiarla.">
        <Link href="/cargar" className="btn"><Plus className="size-4" strokeWidth={2.5} />Cargar gasto</Link>
      </Encabezado>
      <Suspense fallback={<p className="text-tenue">Cargando…</p>}>
        <Tabla searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const GRUPOS_ORDEN: Grupo[] = ["fijos", "esenciales", "gustos", "impuestos", "otros", "sin"];

async function Tabla({ searchParams }: Pick<PageProps<"/personales">, "searchParams">) {
  await io(); // la base (PGlite) lee la hora: se consulta en cada request, no al prerenderizar
  const rol = await exigirAcceso();
  const sp = await searchParams;
  const conCompartidos = sp.compartidos === "1";
  const periodos = await periodosDe(rol, "personal");
  const actual = hoyAR().slice(0, 7);
  if (!periodos.includes(actual)) periodos.unshift(actual);
  periodos.sort().reverse();
  const periodo = typeof sp.mes === "string" && periodos.includes(sp.mes) ? sp.mes : periodos[0];
  const texto = typeof sp.q === "string" ? sp.q : "";
  const categoria = typeof sp.cat === "string" && (LISTA_CATEGORIAS as readonly string[]).includes(sp.cat) ? sp.cat : "";
  const tipo = sp.tipo === "personal" || sp.tipo === "compartido" ? sp.tipo : "";
  const sacados = sp.ver === "sacados";
  const filas = (await gastosPersonales(rol, periodo, conCompartidos, sacados)).filter((f) =>
    coincide(texto, nombreDeGasto(f), f.descripcion, f.nota, f.referencia)
    && (!categoria || (f.categoria ?? SIN_CATEGORIA) === categoria)
    && (!tipo || (f.destino === "compartido") === (tipo === "compartido")));
  const filtrando = Boolean(texto || categoria || tipo || sacados);
  // "me deben": solo en gastos personales comunes de quien sigue deudas
  const conDeudas = sigueIngresos(rol);
  const puedeDeber = (f: (typeof filas)[number]) => conDeudas && f.destino !== "compartido" && f.tipo === "gasto";
  const deudas = conDeudas ? await deudasDeGastos(rol, filas.filter(puedeDeber).map((f) => f.id)) : [];

  const grupos = await gruposDeCategorias();
  const total = filas.reduce((t, f) => t + f.monto, 0);
  // sin filtros se muestra lo que puso: lo personal y, enteros, los compartidos que pagó
  const personal = filas.filter((f) => f.destino !== "compartido").reduce((t, f) => t + f.monto, 0);
  const compartidos = await puestoEnCompartidos(rol, periodo);
  const porGrupo = Object.fromEntries(GRUPOS_ORDEN.map((g) => [g, 0])) as Record<Grupo, number>;
  for (const f of filas) porGrupo[grupoDe(f.categoria, grupos)] += f.monto;
  const url = (p: string, c = conCompartidos) => {
    const q = new URLSearchParams({ mes: p });
    if (c) q.set("compartidos", "1");
    if (texto) q.set("q", texto);
    if (categoria) q.set("cat", categoria);
    if (tipo && c) q.set("tipo", tipo);
    if (sacados) q.set("ver", "sacados");
    return `/personales?${q}`;
  };
  const fijos: Record<string, string> = conCompartidos ? { mes: periodo, compartidos: "1" } : { mes: periodo };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SelectorMes periodos={periodos} actual={periodo} href={(p) => url(p)} />
        <Link
          href={url(periodo, !conCompartidos)} role="switch" aria-checked={conCompartidos}
          className="flex items-center gap-2 text-xs font-medium"
        >
          <span className={`relative h-5 w-9 rounded-full transition ${conCompartidos ? "bg-marca" : "bg-linea"}`}>
            <span className={`absolute top-0.5 size-4 rounded-full bg-papel transition-all ${conCompartidos ? "left-[18px]" : "left-0.5"}`} />
          </span>
          Sumar tu parte de lo compartido
        </Link>
      </div>

      <Filtros
        key={`${texto}|${categoria}|${tipo}|${periodo}|${conCompartidos}|${sacados}`}
        accion="/personales" fijos={fijos} texto={texto}
        filtros={[
          { nombre: "ver", todas: "Lo que cuenta", actual: sacados ? "sacados" : "", opciones: [{ valor: "sacados", texto: "Lo que no cuenta" }] },
          { nombre: "cat", todas: "Todas las categorías", actual: categoria, opciones: categoriasPara(rol, categoria).map((c) => ({ valor: c, texto: c })) },
          ...(conCompartidos ? [{
            nombre: "tipo", todas: "Personal y compartido", actual: tipo,
            opciones: [{ valor: "personal", texto: "Solo personal" }, { valor: "compartido", texto: "Solo compartido" }],
          }] : []),
        ]}
      />

      <section className="panel">
        {filtrando ? (
          <>
            <p className="text-sm text-tenue">{sacados ? "No cuenta en tus gastos" : "Gastaste en lo filtrado"}</p>
            <p className="cifra mt-1 text-4xl font-semibold tracking-tight">{plata(total)}</p>
          </>
        ) : (
          <>
            <p className="text-sm text-tenue">Pusiste en total</p>
            <p className="cifra mt-1 text-4xl font-semibold tracking-tight">{plata(personal + compartidos.puso)}</p>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-superficie-2 px-4 py-3">
                <dt className="flex items-center gap-2 text-xs text-tenue"><i className="size-2 rounded-full bg-serie-personal" />Gastos personales</dt>
                <dd className="cifra mt-1 text-lg font-semibold">{plata(personal)}</dd>
              </div>
              <div className="relative rounded-xl bg-superficie-2 px-4 py-3 transition hover:bg-linea">
                <dt className="flex items-center gap-2 text-xs text-tenue"><i className="size-2 rounded-full bg-serie-compartido" />Compartidos que pagaste vos</dt>
                <dd className="cifra mt-1 text-lg font-semibold">{plata(compartidos.puso)}</dd>
                <dd className="text-xs text-tenue">te tocaba poner {plata(compartidos.leTocaba)}</dd>
                <Link href={`/compartido?mes=${periodo}&pago=yo`} aria-label="Ver los compartidos que pagaste" className="absolute inset-0 rounded-xl" />
              </div>
            </dl>
            <h2 className="mt-6 text-sm font-semibold">{conCompartidos ? "En qué se fue lo tuyo y tu parte de lo compartido" : "En qué se fue lo personal"}</h2>
          </>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {GRUPOS_ORDEN.filter((g) => (g !== "otros" && g !== "sin") || porGrupo[g] > 0).map((g) => (
            <div key={g} className="rounded-xl bg-superficie-2 px-3 py-2.5">
              <span className={`chip ${COLOR_GRUPO[g]}`}>{GRUPOS[g]}</span>
              <p className="cifra mt-1.5 font-semibold">{plata(porGrupo[g])}</p>
              <div className="mt-1.5 h-1 rounded-full bg-linea">
                <div className="h-full rounded-full bg-tinta/60" style={{ width: `${total > 0 ? (porGrupo[g] / total) * 100 : 0}%` }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="panel !px-3 sm:!px-6">
        {filas.length === 0 ? (
          <div className="flex flex-col items-start gap-3 px-2 py-4">
            {filtrando ? (
              <p className="text-sm text-tenue">{sacados ? "Este mes no sacaste ningún gasto." : "Nada con esos filtros en este mes."}</p>
            ) : (
              <>
                <p className="text-sm text-tenue">No hay gastos tuyos en este mes.</p>
                <Link href="/cargar" className="btn-sec"><Plus className="size-4" />Cargar el primero</Link>
              </>
            )}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-tenue">
                <th className="hidden py-2 pr-3 font-medium sm:table-cell">Fecha</th>
                <th className="py-2 pr-3 font-medium">Gasto</th>
                <th className="hidden py-2 pr-3 font-medium md:table-cell">Categoría</th>
                <th className="hidden py-2 pr-3 font-medium md:table-cell">Tipo</th>
                <th className="py-2 text-right font-medium">Monto</th>
                <th><span className="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              <FilasQueQuedan clave={`${texto}|${categoria}|${tipo}|${periodo}|${conCompartidos}|${sacados}`} filas={filas.map((f) => ({ id: f.id, nodo: (
                <FilaGasto
                  rol={rol} grupos={grupos}
                  key={`${f.id}|${f.categoria}|${f.leDeben}`}
                  f={{
                    id: f.id, fecha: f.fecha,
                    descripcion: nombreDeGasto(f),
                    original: nombreDeGasto({ ...f, nota: null }),
                    medio: [
                      f.fuente === "manual" ? "Cargado a mano" : NOMBRES_FUENTE[f.fuente],
                      f.nota && f.nota !== f.descripcion ? f.descripcion : null,
                      !f.nota && esIntermediario(f.descripcion) && f.referencia ? `op. ${f.referencia}` : null,
                    ].filter(Boolean).join(" · "),
                    categoria: f.categoria ?? SIN_CATEGORIA, compartido: f.destino === "compartido",
                    monto: f.monto, total: f.total, editable: f.editable, manual: f.fuente === "manual", sacado: sacados,
                    deudas: puedeDeber(f)
                      ? deudas.filter((x) => x.movimientoId === f.id).map((x) => ({ id: x.id, quien: x.quien, monto: x.monto, cobrada: Boolean(x.cobradaEl) }))
                      : undefined,
                  }}
                />
              ) }))} />
            </tbody>
            <tfoot>
              <tr className="text-sm">
                <td className="pt-3 font-medium sm:hidden">Total</td>
                <td colSpan={2} className="hidden pt-3 font-medium sm:table-cell md:hidden">Total</td>
                <td colSpan={4} className="hidden pt-3 font-medium md:table-cell">Total · {filas.length} gastos</td>
                <td className="cifra pt-3 text-right font-semibold">{plata(total)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        )}
      </section>
    </div>
  );
}
