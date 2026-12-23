"use client";

import { RotateCcw } from "lucide-react";
import { useTransition } from "react";
import { diaYFecha } from "@/lib/fechas";
import type { Borrado } from "@/lib/repositorio";
import { recuperar } from "../cargar/acciones";

const plata = (n: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);

/** Papelera: lo último que se borró. `quien` es el otro, si lo borró el otro. */
export function Borrados({ lista }: { lista: (Borrado & { quien: string | null })[] }) {
  return (
    <details className="panel">
      <summary className="cursor-pointer text-sm font-semibold">Borrados ({lista.length === 50 ? "últimos 50" : lista.length})</summary>
      <ul className="mt-3 text-sm">
        {lista.map((b) => <Fila key={b.id} b={b} />)}
      </ul>
    </details>
  );
}

function Fila({ b }: { b: Borrado & { quien: string | null } }) {
  const [pendiente, empezar] = useTransition();
  return (
    <li className={`fila-tabla flex items-center gap-3 py-2.5 ${pendiente ? "opacity-50" : ""}`}>
      <span className="min-w-0 flex-1">
        <span className="block truncate">{b.nombre}</span>
        <span className="block text-xs text-tenue">
          {diaYFecha(b.fecha)}{b.compartido && " · compartido"} · {b.quien ? `lo borró ${b.quien}` : "lo borraste"} el {b.borradoEl.slice(8, 10)}/{b.borradoEl.slice(5, 7)}
        </span>
      </span>
      <span className="cifra">{plata(b.montoArs)}</span>
      <button
        disabled={pendiente} aria-label={`Recuperar ${b.nombre}`}
        // se vuelve a pedir la página entera: la fila borrada quedó escondida en la lista de arriba
        onClick={() => empezar(async () => { await recuperar(b.id); location.reload(); })}
        className="btn-sec !px-3 !py-1.5"
      >
        <RotateCcw className="size-4" /><span className="hidden sm:inline">Recuperar</span>
      </button>
    </li>
  );
}
