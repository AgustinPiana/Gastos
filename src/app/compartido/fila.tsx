"use client";

import { ArrowDownLeft, ArrowUpRight, Trash2 } from "lucide-react";
import { diaYFecha } from "@/lib/fechas";
import { useState, useTransition } from "react";
import { FechaEditable } from "@/components/fecha-editable";
import { NombreEditable } from "@/components/nombre-editable";
import { categoriasPara, SIN_CATEGORIA } from "@/lib/categorias";
import { borrar, cambiarCategoria } from "../cargar/acciones";

export interface FilaVista {
  id: string;
  fecha: string;
  descripcion: string;
  original: string;
  detalle: string;
  categoria: string | null;
  /** cuánto mueve la cuenta, desde quien mira: + te deben más, − debés más */
  efecto: number;
  total: number;
  esPlata: boolean;
  editable: boolean;
  /** cargado a mano: también se le puede cambiar la fecha */
  manual: boolean;
}

const plata = (n: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);

export function FilaCompartida({ f }: { f: FilaVista }) {
  const [categoria, setCategoria] = useState(f.categoria ?? SIN_CATEGORIA);
  const [pendiente, empezar] = useTransition();
  const [quitada, setQuitada] = useState(false);
  if (quitada) return null;
  const suma = f.efecto >= 0;
  const Icono = suma ? ArrowUpRight : ArrowDownLeft;

  return (
    <li className={`fila-tabla flex items-center gap-3 py-3 ${pendiente ? "opacity-50" : ""}`}>
      <span className={`grid size-9 shrink-0 place-items-center rounded-full ${f.esPlata ? "bg-serie-personal/15 text-serie-personal" : suma ? "bg-compartido/15 text-compartido" : "bg-acento/15 text-acento"}`}>
        <Icono className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <NombreEditable id={f.id} nombre={f.descripcion} original={f.original} editable={f.editable && !f.esPlata} className="font-medium" />
        <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-tenue">
          <span><FechaEditable id={f.id} fecha={f.fecha} editable={f.manual} mostrar={diaYFecha} /></span>
          <span>· {f.detalle}</span>
          {!f.esPlata && (f.editable ? (
            <select
              aria-label="Categoría" value={categoria}
              onChange={(e) => { setCategoria(e.target.value); empezar(() => cambiarCategoria(f.id, e.target.value)); }}
              className="sel -my-1 !px-1 text-xs text-tenue"
            >
              {categoriasPara("yo", categoria).map((c) => <option key={c}>{c}</option>)}
            </select>
          ) : <span>· {categoria}</span>)}
        </span>
      </span>
      <span className="text-right">
        <span className={`cifra block font-medium ${suma ? "text-compartido" : "text-acento"}`}>{suma ? "+" : "−"}{plata(Math.abs(f.efecto))}</span>
        {!f.esPlata && <span className="cifra block text-xs text-tenue">de {plata(f.total)}</span>}
      </span>
      {f.editable && (
        <button
          aria-label="Borrar" title="Borrar"
          onClick={() => { if (confirm(`¿Borrar «${f.descripcion}»? Se borra para los dos y cambia la cuenta. Lo podés recuperar desde Movimientos.`)) { setQuitada(true); empezar(() => borrar(f.id)); } }}
          className="grid size-8 shrink-0 place-items-center rounded-full text-tenue hover:bg-acento/15 hover:text-acento"
        >
          <Trash2 className="size-4" />
        </button>
      )}
    </li>
  );
}
