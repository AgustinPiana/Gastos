"use client";

import { Check, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { CATEGORIAS_INGRESO, DEVOLUCION } from "@/lib/ingresos";
import { quitarCargado } from "../cargar/acciones";
import { categoriaDeIngreso, meCobro } from "./acciones";

const plata = (n: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);

/** Una deuda pendiente: "Me pagó", o "Sí, es esa" si hay una transferencia del mismo monto. */
export function FilaDeuda({ id, quien, monto, gasto, fecha, sugerencia }: {
  id: number; quien: string; monto: number; gasto: string; fecha: string;
  sugerencia: { id: string; texto: string } | null;
}) {
  const [pendiente, empezar] = useTransition();
  const [lista, setLista] = useState(false);
  if (lista) return null;
  const cobrar = (cobroId: string | null) => { setLista(true); empezar(() => meCobro(id, cobroId)); };
  return (
    <li className={`fila-tabla py-3 ${pendiente ? "opacity-50" : ""}`}>
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{quien}</span>
          <span className="block truncate text-xs text-tenue">{gasto} · {fecha}</span>
        </span>
        <span className="cifra font-medium">{plata(monto)}</span>
        <button onClick={() => cobrar(null)} className="btn-sec !px-3 !py-1.5 text-sm"><Check className="size-4" />Me pagó</button>
      </div>
      {sugerencia && (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-compartido/10 px-3 py-2 text-xs">
          <span className="text-compartido">¿Es la transferencia «{sugerencia.texto}»?</span>
          <button onClick={() => cobrar(sugerencia.id)} className="font-medium text-compartido underline-offset-2 hover:underline">Sí, es esa</button>
        </p>
      )}
    </li>
  );
}

export function FilaIngreso({ id, fecha, nombre, medio, categoria, monto, saldaA, borrable }: {
  id: string; fecha: string; nombre: string; medio: string; categoria: string | null; monto: number; saldaA: string[]; borrable: boolean;
}) {
  const [cat, setCat] = useState(categoria ?? "");
  const [pendiente, empezar] = useTransition();
  const [quitada, setQuitada] = useState(false);
  if (quitada) return null;
  const devolucion = categoria === DEVOLUCION;
  return (
    <li className={`fila-tabla flex items-center gap-3 py-3 text-sm ${pendiente ? "opacity-50" : ""}`}>
      <span className="cifra w-[4.5rem] shrink-0 text-xs text-tenue">{fecha}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{nombre}</span>
        {devolucion ? (
          <span className="block text-xs text-compartido">Devolución de {saldaA.join(", ")} · no suma</span>
        ) : (
          <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-tenue">
            {medio} ·
            <select
              aria-label="Categoría" value={cat}
              onChange={(e) => { setCat(e.target.value); empezar(() => categoriaDeIngreso(id, e.target.value)); }}
              className={`sel -my-1 !px-1 text-xs ${cat ? "text-tenue" : "rounded-full bg-marca/15 font-medium text-marca"}`}
            >
              {!cat && <option value="">Sin categoría</option>}
              {CATEGORIAS_INGRESO.map((c) => <option key={c}>{c}</option>)}
            </select>
          </span>
        )}
      </span>
      <span className={`cifra font-medium ${devolucion ? "text-tenue" : "text-compartido"}`}>+{plata(monto)}</span>
      {borrable ? (
        <button
          aria-label="Borrar" title="Borrar"
          onClick={() => { if (confirm(`¿Borrar «${nombre}»?`)) { setQuitada(true); empezar(() => quitarCargado(id)); } }}
          className="grid size-8 shrink-0 place-items-center rounded-full text-tenue hover:bg-acento/15 hover:text-acento"
        >
          <Trash2 className="size-4" />
        </button>
      ) : <span className="w-8 shrink-0" />}
    </li>
  );
}
