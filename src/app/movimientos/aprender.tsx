"use client";

import { createContext, useContext, useState } from "react";

/** Al sacar un gasto de "Sin categoría": ¿aprender el comercio y acomodar los demás iguales? */
const Contexto = createContext<{ aprender: boolean; setAprender: (v: boolean) => void }>({ aprender: true, setAprender: () => {} });

export function ProveedorAprender({ children }: { children: React.ReactNode }) {
  const [aprender, setAprender] = useState(true);
  return <Contexto.Provider value={{ aprender, setAprender }}>{children}</Contexto.Provider>;
}

export const useAprender = () => useContext(Contexto).aprender;

export function InterruptorAprender() {
  const { aprender, setAprender } = useContext(Contexto);
  return (
    <button
      type="button" role="switch" aria-checked={aprender} onClick={() => setAprender(!aprender)}
      className="flex shrink-0 items-center gap-2 text-xs font-medium"
    >
      <span className={`relative h-5 w-9 rounded-full transition ${aprender ? "bg-marca" : "bg-linea"}`}>
        <span className={`absolute top-0.5 size-4 rounded-full bg-papel transition-all ${aprender ? "left-[18px]" : "left-0.5"}`} />
      </span>
      {aprender ? "Aprender comercios" : "Solo este gasto"}
    </button>
  );
}
