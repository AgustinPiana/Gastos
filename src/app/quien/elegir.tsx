"use client";

import { ChevronRight } from "lucide-react";
import { useTransition } from "react";
import { elegirPersona } from "../entrar/acciones";

export function Elegir({ personas, actual }: { personas: ["yo" | "pareja", string][]; actual: "yo" | "pareja" | null }) {
  const [pendiente, empezar] = useTransition();
  return (
    <div className="mt-8 space-y-3">
      {personas.map(([rol, nombre]) => (
        <button
          key={rol} disabled={pendiente} onClick={() => empezar(() => elegirPersona(rol))}
          className="panel flex w-full items-center gap-4 !py-4 text-left transition hover:bg-superficie-2 disabled:opacity-50"
        >
          <span className={`grid size-12 place-items-center rounded-full text-lg font-semibold ${rol === "yo" ? "bg-serie-personal/20 text-serie-personal" : "bg-compartido/20 text-compartido"}`}>
            {nombre.slice(0, 1).toUpperCase()}
          </span>
          <span className="flex-1">
            <span className="block text-lg font-semibold">{nombre}</span>
            {actual === rol && <span className="block text-xs text-tenue">Sos vos ahora</span>}
          </span>
          <ChevronRight className="size-5 text-tenue" />
        </button>
      ))}
    </div>
  );
}
