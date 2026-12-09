import { Search, Tags } from "lucide-react";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { Encabezado, plata } from "@/components/ui";
import { apodoPareja } from "@/lib/config";
import { listarMovimientos, periodosCargados } from "@/lib/repositorio";
import { sinCategoria } from "@/lib/categorias";
import { InterruptorAprender, ProveedorAprender } from "./aprender";
import { FilaMovimiento } from "./fila";

export const metadata = { title: "Movimientos · Linguini" };

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const nombreMes = (p: string) => `${MESES[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`;

export default function Movimientos({ searchParams }: PageProps<"/movimientos">) {
  return (
    <>
      <Encabezado
        titulo="Movimientos"
        bajada="Todo lo guardado. Cambiá destino, reparto o categoría tocando cada valor."
      />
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
  // por defecto, el último mes; con búsqueda o "sin categoría", todos
  const mes = texto(sp.mes) ?? (q || sin ? "todos" : periodos[0]);
  const filas = await listarMovimientos({ periodo: mes === "todos" ? undefined : mes, texto: q, destino, soloSinCategoria: sin });
  const gastos = filas.filter((f) => f.tipo === "gasto" || f.tipo === "reintegro" || f.tipo === "impuesto");
  const total = gastos.reduce((s, f) => s + f.montoArs, 0);
  const apodo = apodoPareja();

  const hayPendientes = filas.some((f) => (f.tipo === "gasto" || f.tipo === "reintegro") && sinCategoria(f.categoria));

  return (
    <ProveedorAprender>
    <div className="space-y-4">
      <form className="panel flex flex-wrap items-end gap-3 !py-4 text-sm">
        <label className="w-40">
          <span className="etiqueta">Mes</span>
          <select name="mes" defaultValue={mes} className="campo">
            <option value="todos">Todos</option>
            {periodos.map((p) => <option key={p} value={p}>{nombreMes(p)}</option>)}
          </select>
        </label>
        <label className="w-36">
          <span className="etiqueta">Destino</span>
          <select name="destino" defaultValue={destino ?? ""} className="campo">
            <option value="">Todos</option>
            <option value="personal">Personal</option>
            <option value="compartido">Compartido</option>
          </select>
        </label>
        <label className="min-w-48 flex-1">
          <span className="etiqueta">Buscar</span>
          <span className="relative block">
            <Search className="pointer-events-none absolute top-1/2 left-3 mt-0.5 size-4 -translate-y-1/2 text-tenue" />
            <input name="q" defaultValue={q} placeholder="Comercio o descripción" className="campo pl-9" />
          </span>
        </label>
        <label className="flex h-[38px] cursor-pointer items-center gap-2 rounded-lg bg-superficie-2 px-3">
          <input type="checkbox" name="sin" value="1" defaultChecked={sin} className="accent-marca" />
          Sin categoría
        </label>
        <button className="btn h-[38px]">Filtrar</button>
        {(q || destino || sin || texto(sp.mes)) && <Link href="/movimientos" className="btn-sec h-[38px]">Limpiar</Link>}
      </form>

      {hayPendientes && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl bg-marca/10 px-5 py-4 text-sm">
          <Tags className="size-4 shrink-0 text-marca" />
          <p className="min-w-60 flex-1">
            Elegí la categoría de los que están <b className="text-marca">Sin categoría</b>. Con «Aprender comercios», Linguini recuerda cada comercio
            y acomoda los demás gastos iguales, ahora y en las próximas importaciones.
          </p>
          <InterruptorAprender />
        </div>
      )}

      <section className="panel !px-3 sm:!px-5">
        <p className="mb-2 px-2 text-sm text-tenue">
          {filas.length === 1000 ? "Los primeros 1000" : filas.length} movimientos
          {gastos.length > 0 && <> · gastos por <span className="cifra font-medium text-tinta">{plata(total)}</span></>}
        </p>
        {filas.length === 0 ? (
          <p className="px-2 py-6 text-sm text-tenue">{sin ? "No queda nada sin categoría. 🎉" : "No hay movimientos con ese filtro."}</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-tenue">
                <th className="px-2 py-2 font-medium">Fecha</th>
                <th className="px-2 py-2 font-medium">Comercio</th>
                <th className="hidden px-2 py-2 font-medium md:table-cell">Destino</th>
                <th className="hidden px-2 py-2 font-medium md:table-cell">Categoría</th>
                <th className="px-2 py-2 text-right font-medium">Monto</th>
                <th className="py-2 font-medium"><span className="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              {/* la key cambia con la clasificación: si una regla corrige la fila desde otra, se redibuja */}
              {filas.map((f) => <FilaMovimiento key={`${f.id}|${f.destino}|${f.categoria}|${f.parteMia}`} m={f} apodo={apodo} />)}
            </tbody>
          </table>
        )}
      </section>
    </div>
    </ProveedorAprender>
  );
}
