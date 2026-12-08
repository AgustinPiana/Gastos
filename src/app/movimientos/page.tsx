import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { apodoPareja } from "@/lib/config";
import { listarMovimientos, periodosCargados } from "@/lib/repositorio";
import { FilaMovimiento } from "./fila";

export const metadata = { title: "Movimientos · Linguini" };

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const nombreMes = (p: string) => `${MESES[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`;
const plata = (n: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);

export default function Movimientos({ searchParams }: PageProps<"/movimientos">) {
  return (
    <>
      <h1 className="mt-6 mb-2 text-3xl font-semibold tracking-tight">Movimientos</h1>
      <p className="mb-8 max-w-2xl text-sm text-tenue">
        Todo lo guardado. Corregí destino, categoría o reparto acá; para que el cambio se repita la próxima vez, creá una regla.
      </p>
      <Suspense fallback={<p className="text-tenue">Cargando…</p>}>
        <Lista searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const texto = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

async function Lista({ searchParams }: Pick<PageProps<"/movimientos">, "searchParams">) {
  await io(); // la base (PGlite) lee la hora: se consulta en cada request, no al prerenderizar
  const sp = await searchParams;
  const periodos = await periodosCargados();
  const q = texto(sp.q)?.trim() || undefined;
  const destino = texto(sp.destino) === "personal" || texto(sp.destino) === "compartido" ? (texto(sp.destino) as "personal" | "compartido") : undefined;
  const sin = texto(sp.sin) === "1";
  // por defecto, el último mes; con búsqueda de texto, todos
  const mes = texto(sp.mes) ?? (q || sin ? "todos" : periodos[0]);
  const filas = await listarMovimientos({ periodo: mes === "todos" ? undefined : mes, texto: q, destino, soloSinCategoria: sin });
  const gastos = filas.filter((f) => f.tipo === "gasto" || f.tipo === "reintegro" || f.tipo === "impuesto");
  const total = gastos.reduce((s, f) => s + f.montoArs, 0);

  return (
    <>
      <form className="mb-8 flex flex-wrap items-end gap-x-6 gap-y-3 text-sm">
        <label>
          <span className="block text-xs text-tenue">Mes</span>
          <select name="mes" defaultValue={mes} className="mt-1 border-b border-linea bg-transparent py-1.5 outline-none focus:border-tinta">
            <option value="todos">Todos</option>
            {periodos.map((p) => <option key={p} value={p}>{nombreMes(p)}</option>)}
          </select>
        </label>
        <label>
          <span className="block text-xs text-tenue">Destino</span>
          <select name="destino" defaultValue={destino ?? ""} className="mt-1 border-b border-linea bg-transparent py-1.5 outline-none focus:border-tinta">
            <option value="">Todos</option>
            <option value="personal">Personal</option>
            <option value="compartido">Compartido</option>
          </select>
        </label>
        <label className="min-w-48 flex-1 sm:max-w-xs">
          <span className="block text-xs text-tenue">Buscar</span>
          <input name="q" defaultValue={q} placeholder="Comercio o descripción" className="mt-1 block w-full border-b border-linea bg-transparent py-1.5 outline-none focus:border-tinta" />
        </label>
        <label className="flex items-center gap-2 py-1.5">
          <input type="checkbox" name="sin" value="1" defaultChecked={sin} />
          Solo sin categoría
        </label>
        <button className="py-1.5 font-medium underline underline-offset-4">Filtrar</button>
        {(q || destino || sin || texto(sp.mes)) && <Link href="/movimientos" className="py-1.5 text-tenue hover:text-tinta">Limpiar</Link>}
      </form>

      <p className="mb-3 text-sm text-tenue">
        {filas.length === 1000 ? "Los primeros 1000" : filas.length} movimientos
        {gastos.length > 0 && <> · gastos por <span className="cifra text-tinta">{plata(total)}</span></>}
      </p>

      {filas.length === 0 ? (
        <p className="text-sm text-tenue">No hay movimientos con ese filtro.</p>
      ) : (
        <div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-linea text-left text-xs text-tenue">
                <th className="py-2 pr-3 font-normal">Fecha</th>
                <th className="py-2 pr-3 font-normal">Comercio</th>
                <th className="hidden py-2 pr-3 font-normal md:table-cell">Destino</th>
                <th className="hidden py-2 pr-3 font-normal md:table-cell">Categoría</th>
                <th className="py-2 text-right font-normal">Monto</th>
                <th className="py-2 pl-2 font-normal"><span className="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => <FilaMovimiento key={f.id} m={f} apodo={apodoPareja()} />)}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
