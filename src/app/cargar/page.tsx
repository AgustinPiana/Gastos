import { Suspense } from "react";
import { Encabezado } from "@/components/ui";
import { exigirAcceso } from "@/lib/acceso";
import { apodoDelOtro } from "@/lib/config";
import { sigueIngresos } from "@/lib/ingresos";
import { FormularioCarga, type Modo } from "./formulario";

export const metadata = { title: "Cargar · Linguini" };

export default function Cargar({ searchParams }: PageProps<"/cargar">) {
  return (
    <div className="mx-auto max-w-xl">
      <Encabezado titulo="Cargar" bajada="Un gasto, o plata que se pasaron entre ustedes." />
      <Suspense fallback={<p className="text-tenue">Cargando…</p>}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Contenido({ searchParams }: Pick<PageProps<"/cargar">, "searchParams">) {
  const rol = await exigirAcceso();
  const { tipo } = await searchParams;
  const modo: Modo = tipo === "plata" ? "plata" : tipo === "compartido" ? "compartido" : tipo === "ingreso" && sigueIngresos(rol) ? "ingreso" : "personal";
  return <FormularioCarga rol={rol} otro={apodoDelOtro(rol)} inicial={modo} />;
}
