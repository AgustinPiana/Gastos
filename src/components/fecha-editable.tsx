"use client";

import { Check, Pencil, X } from "lucide-react";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { cambiarFecha } from "@/app/cargar/acciones";

/**
 * La fecha de un gasto. Si se cargó a mano, tocándola se corrige; la de un resumen no se toca.
 * Se guarda con el botón (o Enter) y no al cambiar: escribiendo la fecha se pasa por otras que también son válidas.
 */
export function FechaEditable({ id, fecha, editable, mostrar }: {
  id: string; fecha: string; editable: boolean; mostrar: (iso: string) => ReactNode;
}) {
  const [valor, setValor] = useState(fecha);
  const [ultima, setUltima] = useState(fecha);
  const [editando, setEditando] = useState(false);
  const [error, setError] = useState(false);
  const [pendiente, empezar] = useTransition();
  const campo = useRef<HTMLInputElement>(null);

  // si la fecha guardada cambió, se muestra esa
  if (fecha !== ultima) {
    setUltima(fecha);
    setValor(fecha);
  }

  if (!editable) return <>{mostrar(valor)}</>;

  if (editando) {
    const guardar = () => {
      const nueva = campo.current?.value;
      if (!nueva || !campo.current?.checkValidity()) return campo.current?.reportValidity();
      setEditando(false);
      if (nueva === valor) return;
      const anterior = valor;
      setValor(nueva);
      setError(false);
      empezar(async () => {
        try {
          await cambiarFecha(id, nueva);
        } catch {
          setValor(anterior);
          setError(true);
        }
      });
    };
    return (
      <span className="inline-flex flex-wrap items-center gap-1">
        <input
          ref={campo} type="date" autoFocus required min="2000-01-01" max="2099-12-31" defaultValue={valor} aria-label="Fecha del gasto"
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); guardar(); }
            if (e.key === "Escape") setEditando(false);
          }}
          className="campo !mt-0 !w-auto !px-2 !py-1"
        />
        <button type="button" onClick={guardar} aria-label="Guardar fecha" title="Guardar" className="grid size-8 shrink-0 place-items-center rounded-full text-marca hover:bg-superficie-2">
          <Check className="size-4" />
        </button>
        <button type="button" onClick={() => setEditando(false)} aria-label="Cancelar" title="Cancelar" className="grid size-8 shrink-0 place-items-center rounded-full text-tenue hover:bg-superficie-2">
          <X className="size-4" />
        </button>
      </span>
    );
  }

  return (
    <>
      <button
        type="button" onClick={() => setEditando(true)} title="Cambiar la fecha" aria-label="Cambiar la fecha"
        className={`group/fecha inline-flex items-center gap-1 text-left hover:text-marca ${pendiente ? "opacity-50" : ""}`}
      >
        <span>{mostrar(valor)}</span>
        <Pencil className="size-3 shrink-0 opacity-40 transition md:opacity-0 md:group-hover/fecha:opacity-100" />
      </button>
      {error && <span className="block text-acento">No se pudo guardar.</span>}
    </>
  );
}
