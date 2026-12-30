import { io } from "next/cache";
import { Suspense } from "react";
import { Encabezado } from "@/components/ui";
import { exigirAcceso } from "@/lib/acceso";
import { CATEGORIAS, categoriasPara, SIN_CATEGORIA } from "@/lib/categorias";
import { gruposDeCategorias } from "@/lib/grupos";
import { obtenerReglas } from "@/lib/repositorio";
import { ListaReglas, NuevaRegla } from "./editor";
import { HojaDeGrupos } from "./grupos";

export const metadata = { title: "Reglas · Linguini" };

export default function Reglas() {
  return (
    <>
      <Encabezado
        titulo="Reglas"
        bajada="Si el comercio contiene el texto, el gasto toma esa categoría (y, si la regla lo dice, va a personal o compartido). Cuando dos coinciden, gana la más específica. Las que recordás desde un gasto guardan solo la categoría."
      />
      <section className="panel mb-4">
        <h2 className="titulo-panel">Nueva regla</h2>
        <NuevaRegla />
      </section>
      <Suspense fallback={<p className="text-tenue">Cargando…</p>}>
        <Lista />
      </Suspense>
      <section id="grupos" className="panel mt-4 scroll-mt-20">
        <h2 className="text-sm font-semibold">Grupos</h2>
        <p className="mt-1 mb-5 max-w-2xl text-xs leading-relaxed text-tenue">
          A qué grupo va cada categoría. Si la cambiás, vale para los dos y se acomodan también los gastos y los meses anteriores.
        </p>
        <Suspense fallback={<p className="text-tenue">Cargando…</p>}>
          <Grupos />
        </Suspense>
      </section>
    </>
  );
}

async function Grupos() {
  await io();
  const rol = await exigirAcceso();
  const grupos = await gruposDeCategorias();
  return (
    <HojaDeGrupos categorias={categoriasPara(rol).filter((c) => c !== SIN_CATEGORIA).map((c) => ({ categoria: c, grupo: grupos[c], original: CATEGORIAS[c] }))} />
  );
}

async function Lista() {
  await io(); // la base (PGlite) lee la hora: se consulta en cada request, no al prerenderizar
  return (
    <section className="panel">
      <ListaReglas reglas={await obtenerReglas()} />
    </section>
  );
}
