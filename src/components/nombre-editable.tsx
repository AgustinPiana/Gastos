"use client";

import { Pencil } from "lucide-react";
import { useState, useTransition } from "react";
import { renombrar } from "@/app/cargar/acciones";

/** El nombre de un gasto: tocándolo se le pone uno propio. Vacío vuelve al del resumen. */
export function NombreEditable({ id, nombre, original, editable, className = "" }: {
  id: string; nombre: string; original: string; editable: boolean; className?: string;
}) {
  const [valor, setValor] = useState(nombre);
  const [editando, setEditando] = useState(false);
  const [pendiente, empezar] = useTransition();

  if (!editable) return <span className={className}>{valor}</span>;
  if (editando) {
    const guardar = (texto: string) => {
      setEditando(false);
      const limpio = texto.trim();
      if (limpio === valor) return;
      setValor(limpio || original);
      empezar(() => renombrar(id, limpio === original ? "" : limpio));
    };
    return (
      <input
        autoFocus defaultValue={valor} maxLength={60} aria-label="Nombre del gasto"
        onBlur={(e) => guardar(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") setEditando(false);
        }}
        className="campo !mt-0 !w-full max-w-72 !py-1"
      />
    );
  }
  return (
    <button
      type="button" onClick={() => setEditando(true)} title={valor === original ? "Ponerle nombre" : `Original: ${original}`}
      className={`group/nombre inline-flex max-w-full items-center gap-1.5 text-left hover:text-marca ${pendiente ? "opacity-50" : ""} ${className}`}
    >
      <span className="line-clamp-2 [overflow-wrap:anywhere]">{valor}</span>
      <Pencil className="size-3 shrink-0 text-tenue opacity-40 transition md:opacity-0 md:group-hover/nombre:opacity-100" />
    </button>
  );
}
