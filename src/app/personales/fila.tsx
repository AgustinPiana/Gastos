"use client";

import { Eye, EyeOff, HandCoins, Trash2 } from "lucide-react";
import { diaSemana, diaYFecha } from "@/lib/fechas";
import { useState, useTransition } from "react";
import type { Rol } from "@/lib/acceso";
import { FechaEditable } from "@/components/fecha-editable";
import { NombreEditable } from "@/components/nombre-editable";
import { categoriasPara, GRUPOS, grupoDe, type Grupo, type GruposDeCategorias } from "@/lib/categorias";
import { borrar, cambiarCategoria, contarGasto } from "../cargar/acciones";
import { EditorDeudas, ResumenDeudas, type DeudaFila } from "./me-deben";

export interface FilaPersonal {
  id: string;
  fecha: string;
  descripcion: string;
  /** lo que dice el resumen, para volver atrás si le borran el nombre */
  original: string;
  medio: string;
  categoria: string;
  compartido: boolean;
  monto: number;
  total: number;
  editable: boolean;
  /** cargado a mano: también se le puede cambiar la fecha */
  manual: boolean;
  /** está en la lista de lo que no cuenta */
  sacado?: boolean;
  /** quiénes te deben de este gasto; undefined = esta persona no sigue deudas o no se puede */
  deudas?: DeudaFila[];
}

export const COLOR_GRUPO: Record<Grupo, string> = {
  fijos: "bg-serie-personal/15 text-serie-personal",
  esenciales: "bg-serie-compartido/15 text-compartido",
  gustos: "bg-marca/15 text-marca",
  impuestos: "bg-acento/15 text-acento",
  otros: "bg-superficie-2 text-tenue",
  sin: "bg-marca/15 text-marca",
};

const plata = (n: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);

export function FilaGasto({ f, rol, grupos }: { f: FilaPersonal; rol: Rol; grupos: GruposDeCategorias }) {
  const [categoria, setCategoria] = useState(f.categoria);
  const [pendiente, empezar] = useTransition();
  const [quitada, setQuitada] = useState(false);
  const [deudasAbiertas, setDeudasAbiertas] = useState(false);
  if (quitada) return null;
  const grupo = grupoDe(categoria, grupos);

  const selector = f.editable ? (
    <select
      aria-label="Categoría" value={categoria}
      onChange={(e) => { setCategoria(e.target.value); empezar(() => cambiarCategoria(f.id, e.target.value)); }}
      className={`sel -ml-1.5 ${grupo === "sin" ? "rounded-full bg-marca/15 font-medium text-marca" : ""}`}
    >
      {categoriasPara(rol, categoria).map((c) => <option key={c}>{c}</option>)}
    </select>
  ) : <span>{categoria}</span>;

  return (
    <>
    <tr className={`${deudasAbiertas ? "" : "fila-tabla"} align-middle ${pendiente ? "opacity-50" : ""}`}>
      <td className="cifra hidden py-2.5 pr-3 text-xs text-tenue sm:table-cell">
        <FechaEditable id={f.id} fecha={f.fecha} editable={f.manual} mostrar={(x) => <><span className="block">{diaSemana(x)}</span>{x.slice(8, 10)}/{x.slice(5, 7)}</>} />
      </td>
      <td className="py-2.5 pr-3">
        <NombreEditable id={f.id} nombre={f.descripcion} original={f.original} editable={f.editable} className="font-medium" />
        <span className="block text-xs text-tenue">
          <span className="cifra sm:hidden"><FechaEditable id={f.id} fecha={f.fecha} editable={f.manual} mostrar={diaYFecha} /> · </span>{f.medio}{f.compartido && <span className="text-compartido"> · tu parte de {plata(f.total)}</span>}
        </span>
        {f.deudas && <ResumenDeudas total={f.total} deudas={f.deudas} />}
        <span className="mt-1 flex flex-wrap items-center gap-2 md:hidden">
          {selector}
          <span className={`chip ${COLOR_GRUPO[grupo]}`}>{GRUPOS[grupo]}</span>
        </span>
      </td>
      <td className="hidden py-2.5 pr-3 md:table-cell">{selector}</td>
      <td className="hidden py-2.5 pr-3 md:table-cell"><span className={`chip ${COLOR_GRUPO[grupo]}`}>{GRUPOS[grupo]}</span></td>
      <td className={`cifra py-2.5 text-right font-medium ${f.sacado ? "text-tenue line-through" : ""}`}>{plata(f.monto)}</td>
      <td className="w-[4.5rem] py-2 text-right sm:w-[6.5rem] sm:whitespace-nowrap">
        {f.deudas && !f.sacado && (
          <button
            aria-label="Me deben" title="Me deben: pagaste por otros" aria-expanded={deudasAbiertas}
            onClick={() => setDeudasAbiertas(!deudasAbiertas)}
            className={`inline-grid size-8 place-items-center rounded-full hover:bg-superficie-2 ${f.deudas.length || deudasAbiertas ? "text-marca" : "text-tenue hover:text-tinta"}`}
          >
            <HandCoins className="size-4" />
          </button>
        )}
        {f.editable && (
          <button
            aria-label={f.sacado ? "Volver a contar" : "Que no cuente"} title={f.sacado ? "Volver a contar" : "Que no cuente (ni tuyo ni compartido)"}
            onClick={() => { setQuitada(true); empezar(() => contarGasto(f.id, Boolean(f.sacado))); }}
            className="inline-grid size-8 place-items-center rounded-full text-tenue hover:bg-superficie-2 hover:text-tinta"
          >
            {f.sacado ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
          </button>
        )}
        {f.editable && (
          <button
            aria-label="Borrar" title="Borrar"
            onClick={() => { if (confirm(`¿Borrar «${f.descripcion}»?${f.compartido ? " Es compartido: se borra para los dos." : ""} Lo podés recuperar desde Movimientos.`)) { setQuitada(true); empezar(() => borrar(f.id)); } }}
            className="inline-grid size-8 place-items-center rounded-full text-tenue hover:bg-acento/15 hover:text-acento"
          >
            <Trash2 className="size-4" />
          </button>
        )}
      </td>
    </tr>
    {deudasAbiertas && f.deudas && (
      <tr className="fila-tabla">
        <td colSpan={6} className="pb-3">
          <EditorDeudas movimientoId={f.id} total={f.total} deudas={f.deudas} cerrar={() => setDeudasAbiertas(false)} />
        </td>
      </tr>
    )}
    </>
  );
}
