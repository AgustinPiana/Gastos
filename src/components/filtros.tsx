"use client";

import { Search, X } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { useRef } from "react";

export interface OpcionFiltro {
  nombre: string;
  /** primera opción: "todas" (valor vacío) */
  todas: string;
  opciones: { valor: string; texto: string }[];
  actual: string;
}

/**
 * Buscador y filtros de una lista. Van en la URL (se pueden compartir y sobreviven al cambiar de mes);
 * los desplegables aplican al elegir, el texto al apretar Enter.
 */
export function Filtros({ accion, fijos, texto, filtros }: {
  accion: string;
  /** parámetros que se mantienen (mes, etc.) */
  fijos: Record<string, string>;
  texto: string;
  filtros: OpcionFiltro[];
}) {
  const form = useRef<HTMLFormElement>(null);
  const hayFiltro = Boolean(texto) || filtros.some((f) => f.actual);
  const limpiar = `${accion}?${new URLSearchParams(fijos)}`;

  return (
    <Form ref={form} action={accion} className="flex flex-wrap items-center gap-2" role="search">
      {Object.entries(fijos).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <label className="relative min-w-44 flex-1 sm:max-w-64">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tenue" />
        <input
          name="q" defaultValue={texto} placeholder="Buscar" aria-label="Buscar" type="search"
          className="campo !mt-0 !rounded-full !py-1.5 !pl-9"
        />
      </label>
      {filtros.map((f) => (
        <select
          key={f.nombre} name={f.nombre} defaultValue={f.actual} aria-label={f.todas}
          onChange={() => form.current?.requestSubmit()}
          className={`rounded-full px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-marca/60 ${f.actual ? "bg-marca/15 font-medium text-marca" : "bg-superficie-2 text-tenue"}`}
        >
          <option value="">{f.todas}</option>
          {f.opciones.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
        </select>
      ))}
      {hayFiltro && (
        <Link href={limpiar} className="inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-xs text-tenue hover:text-tinta">
          <X className="size-3.5" />Limpiar
        </Link>
      )}
    </Form>
  );
}
