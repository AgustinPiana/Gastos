"use client";

import { useState, useTransition } from "react";
import { GRUPOS, GRUPOS_ELEGIBLES, type Categoria, type Grupo } from "@/lib/categorias";
import { moverCategoria } from "./acciones";

/** La hoja de grupos: cada categoría, en su grupo, con un desplegable para pasarla a otro. */
export function HojaDeGrupos({ categorias }: { categorias: { categoria: Categoria; grupo: Grupo; original: Grupo }[] }) {
  const [filas, setFilas] = useState(categorias);
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();

  const mover = (categoria: Categoria, grupo: Grupo) => {
    const anterior = filas.find((f) => f.categoria === categoria)!.grupo;
    const poner = (g: Grupo) => setFilas((xs) => xs.map((f) => (f.categoria === categoria ? { ...f, grupo: g } : f)));
    poner(grupo);
    setError(null);
    empezar(async () => {
      try { await moverCategoria(categoria, grupo); } catch { poner(anterior); setError(`No se pudo mover ${categoria}. Probá de nuevo.`); }
    });
  };

  return (
    <div className="space-y-5">
      {error && <p role="alert" className="rounded-xl bg-acento/15 px-4 py-3 text-sm text-acento">{error}</p>}
      <div className="grid gap-x-8 gap-y-5 md:grid-cols-2">
        {GRUPOS_ELEGIBLES.map((g) => {
          const del = filas.filter((f) => f.grupo === g);
          return (
            <section key={g} aria-label={GRUPOS[g]}>
              <h3 className="mb-1 text-xs font-medium text-tenue">{GRUPOS[g]} · {del.length}</h3>
              {del.length === 0 && <p className="py-2 text-sm text-tenue">Ninguna categoría.</p>}
              <ul>
                {del.map((f) => (
                  <li key={f.categoria} className="fila-tabla flex items-center justify-between gap-3 py-1.5 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{f.categoria}</span>
                      {f.grupo !== f.original && <span className="block text-xs text-marca">cambiada · venía en {GRUPOS[f.original]}</span>}
                    </span>
                    <select aria-label={`Grupo de ${f.categoria}`} value={f.grupo} disabled={guardando}
                      onChange={(e) => mover(f.categoria, e.target.value as Grupo)} className="sel shrink-0 py-1.5 text-tenue">
                      {GRUPOS_ELEGIBLES.map((x) => <option key={x} value={x}>{GRUPOS[x]}</option>)}
                    </select>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
